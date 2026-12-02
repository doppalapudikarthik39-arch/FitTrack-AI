import csv
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import FoodItem


INDIAN_FOOD_CSV = (
    Path(__file__).resolve().parents[3]
    / "datasets"
    / "indian_foods"
    / "Indian_Food_Nutrition_Processed.csv"
)
INDIAN_BASIS_DESCRIPTION = "Verified nutrient values are per 100 g edible portion."


def _source_number(value: str | None) -> float | None:
    if value is None or not value.strip():
        return None
    try:
        return float(value)
    except ValueError:
        return None


def import_indian_foods(db: Session, csv_path: Path = INDIAN_FOOD_CSV) -> int:
    if not csv_path.is_file():
        return 0

    existing_ids = set(
        db.scalars(
            select(FoodItem.source_id).where(FoodItem.source == "indian_foods")
        ).all()
    )
    imported = 0
    with csv_path.open(encoding="utf-8-sig", newline="") as source_file:
        reader = csv.DictReader(source_file)
        for row_number, row in enumerate(reader, start=1):
            source_id = str(row_number)
            if source_id in existing_ids:
                continue
            nutrients = {
                "calories_kcal": _source_number(row.get("Calories (kcal)")),
                "carbohydrates_g": _source_number(row.get("Carbohydrates (g)")),
                "protein_g": _source_number(row.get("Protein (g)")),
                "fats_g": _source_number(row.get("Fats (g)")),
                "free_sugar_g": _source_number(row.get("Free Sugar (g)")),
                "fibre_g": _source_number(row.get("Fibre (g)")),
                "sodium_mg": _source_number(row.get("Sodium (mg)")),
                "calcium_mg": _source_number(row.get("Calcium (mg)")),
                "iron_mg": _source_number(row.get("Iron (mg)")),
                "vitamin_c_mg": _source_number(row.get("Vitamin C (mg)")),
                "folate_ug": _source_number(row.get("Folate (µg)")),
            }
            db.add(
                FoodItem(
                    source="indian_foods",
                    source_id=source_id,
                    name=row["Dish Name"].strip(),
                    calories_kcal=nutrients.get("calories_kcal"),
                    protein_g=nutrients.get("protein_g"),
                    carbohydrates_g=nutrients.get("carbohydrates_g"),
                    fats_g=nutrients.get("fats_g"),
                    nutrient_data=nutrients,
                    basis_description=INDIAN_BASIS_DESCRIPTION,
                    basis_confirmed=True,
                )
            )
            existing_ids.add(source_id)
            imported += 1

    if imported:
        db.commit()
    return imported
