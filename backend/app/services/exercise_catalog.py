import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Exercise


EXERCISE_DATASET = (
    Path(__file__).resolve().parents[3]
    / "datasets"
    / "exercises"
    / "free-exercise-db-main"
    / "exercises"
)


def import_missing_exercises(db: Session, dataset_path: Path = EXERCISE_DATASET) -> int:
    if not dataset_path.is_dir():
        return 0

    existing_ids = set(db.scalars(select(Exercise.id)).all())
    imported = 0
    for path in sorted(dataset_path.glob("*.json")):
        record = json.loads(path.read_text(encoding="utf-8"))
        exercise_id = record.get("id", path.stem)
        if exercise_id in existing_ids:
            continue
        db.add(
            Exercise(
                id=exercise_id,
                name=record.get("name", path.stem.replace("_", " ")),
                force=record.get("force"),
                level=record["level"],
                mechanic=record.get("mechanic"),
                equipment=record.get("equipment"),
                primary_muscles=record.get("primaryMuscles", []),
                secondary_muscles=record.get("secondaryMuscles", []),
                instructions=record.get("instructions", []),
                category=record["category"],
                images=record.get("images", []),
            )
        )
        existing_ids.add(exercise_id)
        imported += 1

    if imported:
        db.commit()
    return imported
