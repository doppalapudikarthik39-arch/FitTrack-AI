from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import FoodItem, FoodLog, User
from ..schemas import (
    FoodItemResponse,
    FoodLogInput,
    FoodLogResponse,
    FoodLogUpdate,
    NutritionSummaryResponse,
)
from .auth import get_authenticated_user


router = APIRouter(prefix="/api/nutrition", tags=["nutrition"])
BASIS_UNAVAILABLE = "The Indian-food CSV does not specify a serving or per-100-g basis; gram-scaled nutrients are unavailable."
USDA_LINKS_UNAVAILABLE = "USDA food search is unavailable: the supplied export is missing food.csv and food_nutrient.csv mappings."
EMPTY_TOTALS = {
    "calories_kcal": 0.0,
    "protein_g": 0.0,
    "carbohydrates_g": 0.0,
    "fats_g": 0.0,
}
NUTRIENT_KEYS = ("calories_kcal", "protein_g", "carbohydrates_g", "fats_g")


def _day_bounds(target_date: date, timezone_offset_minutes: int) -> tuple[datetime, datetime]:
    local_timezone = timezone(timedelta(minutes=-timezone_offset_minutes))
    start = datetime.combine(target_date, time.min, tzinfo=local_timezone).astimezone(timezone.utc)
    return start, start + timedelta(days=1)


def _calculate_nutrients(food: FoodItem, quantity_g: float) -> dict | None:
    if not food.basis_confirmed:
        return None
    scale = quantity_g / 100.0
    calculated = {}
    for key in NUTRIENT_KEYS:
        value = food.nutrient_data.get(key)
        if value is None:
            return None
        calculated[key] = round(float(value) * scale, 2)
    return calculated


def _food_payload(food: FoodItem) -> dict:
    return {
        "id": food.id,
        "source": food.source,
        "name": food.name,
        "nutrient_data": food.nutrient_data,
        "basis_description": food.basis_description,
        "basis_confirmed": food.basis_confirmed,
    }


def _log_payload(food_log: FoodLog) -> dict:
    food = food_log.food_item
    reason = None if food.basis_confirmed else food.basis_description
    return {
        "id": food_log.id,
        "quantity_g": food_log.quantity_g,
        "meal_type": food_log.meal_type,
        "consumed_at": food_log.consumed_at,
        "food": _food_payload(food),
        "calculated_nutrients": _calculate_nutrients(food, food_log.quantity_g),
        "unavailable_reason": reason,
    }


@router.get("/foods", response_model=list[FoodItemResponse])
def search_foods(
    search: str = Query(default="", max_length=120),
    source: str = Query(default="indian_foods", pattern="^(indian_foods|usda_foundation)$"),
    limit: int = Query(default=30, ge=1, le=100),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    del user
    if source == "usda_foundation":
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=USDA_LINKS_UNAVAILABLE)
    query = select(FoodItem).where(FoodItem.source == source)
    if search.strip():
        query = query.where(FoodItem.name.ilike(f"%{search.strip()}%"))
    foods = db.scalars(query.order_by(FoodItem.name).limit(limit)).all()
    return [_food_payload(food) for food in foods]


@router.post("/logs", response_model=FoodLogResponse, status_code=status.HTTP_201_CREATED)
def add_food_log(
    payload: FoodLogInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    food = db.get(FoodItem, payload.food_item_id)
    if food is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food item not found")
    entry = FoodLog(
        user_id=user.id,
        food_item_id=food.id,
        quantity_g=payload.quantity_g,
        meal_type=payload.meal_type,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    entry.food_item = food
    return _log_payload(entry)


@router.get("/logs", response_model=list[FoodLogResponse])
def list_food_logs(
    target_date: date | None = Query(default=None, alias="date"),
    timezone_offset_minutes: int = Query(default=0, ge=-840, le=840),
    limit: int = Query(default=100, ge=1, le=500),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    query = (
        select(FoodLog)
        .options(joinedload(FoodLog.food_item))
        .where(FoodLog.user_id == user.id)
    )
    if target_date:
        start, end = _day_bounds(target_date, timezone_offset_minutes)
        query = query.where(FoodLog.consumed_at >= start, FoodLog.consumed_at < end)
    entries = db.scalars(query.order_by(FoodLog.consumed_at.desc()).limit(limit)).all()
    return [_log_payload(entry) for entry in entries]


@router.get("/summary", response_model=NutritionSummaryResponse)
def nutrition_summary(
    target_date: date = Query(default_factory=lambda: datetime.now(timezone.utc).date(), alias="date"),
    timezone_offset_minutes: int = Query(default=0, ge=-840, le=840),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    start, end = _day_bounds(target_date, timezone_offset_minutes)
    entries = db.scalars(
        select(FoodLog)
        .options(joinedload(FoodLog.food_item))
        .where(FoodLog.user_id == user.id, FoodLog.consumed_at >= start, FoodLog.consumed_at < end)
        .order_by(FoodLog.consumed_at.desc())
    ).all()
    totals = dict(EMPTY_TOTALS)
    for entry in entries:
        calculated = _calculate_nutrients(entry.food_item, entry.quantity_g)
        if calculated is None:
            continue
        for key in NUTRIENT_KEYS:
            totals[key] += calculated.get(key, 0.0)
    calculated = all(entry.food_item.basis_confirmed for entry in entries) if entries else True
    unavailable = any(not entry.food_item.basis_confirmed for entry in entries)
    return {
        "date": target_date.isoformat(),
        "entries": [_log_payload(entry) for entry in entries],
        "totals": totals if calculated else EMPTY_TOTALS,
        "calculated": calculated,
        "unavailable_reason": None if not unavailable else BASIS_UNAVAILABLE,
    }


@router.delete("/logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_food_log(
    log_id: int,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(select(FoodLog).where(FoodLog.id == log_id, FoodLog.user_id == user.id))
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food log not found")
    db.delete(entry)
    db.commit()


@router.put("/logs/{log_id}", response_model=FoodLogResponse)
def update_food_log(
    log_id: int,
    payload: FoodLogUpdate,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(
        select(FoodLog)
        .options(joinedload(FoodLog.food_item))
        .where(FoodLog.id == log_id, FoodLog.user_id == user.id)
    )
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food log not found")
    entry.quantity_g = payload.quantity_g
    entry.meal_type = payload.meal_type
    db.commit()
    db.refresh(entry)
    entry.food_item = entry.food_item
    return _log_payload(entry)


@router.delete("/logs", status_code=status.HTTP_204_NO_CONTENT)
def clear_food_logs(
    target_date: date = Query(alias="date"),
    timezone_offset_minutes: int = Query(default=0, ge=-840, le=840),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    start, end = _day_bounds(target_date, timezone_offset_minutes)
    entries = db.scalars(
        select(FoodLog).where(
            FoodLog.user_id == user.id,
            FoodLog.consumed_at >= start,
            FoodLog.consumed_at < end,
        )
    ).all()
    for entry in entries:
        db.delete(entry)
    db.commit()
