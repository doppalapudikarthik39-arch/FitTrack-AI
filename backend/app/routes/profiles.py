from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User, UserProfile, WeightHistory
from ..schemas import UserProfileInput, UserProfileResponse
from .auth import get_authenticated_user


router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=UserProfileResponse | None)
def get_profile(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    return db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))


@router.put("", response_model=UserProfileResponse)
def save_profile(
    payload: UserProfileInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    previous_weight = None if profile is None else float(profile.weight_kg)
    if profile is None:
        profile = UserProfile(user_id=user.id, **payload.model_dump())
        db.add(profile)
    else:
        for field, value in payload.model_dump().items():
            setattr(profile, field, value)

    if previous_weight is not None and previous_weight != payload.weight_kg:
        db.add(WeightHistory(user_id=user.id, weight_kg=payload.weight_kg))

    try:
        db.commit()
    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save your profile. Please try again.",
        ) from error
    db.refresh(profile)
    return profile