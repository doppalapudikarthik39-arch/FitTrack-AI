from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import (
    User,
    WorkoutPlan,
    WorkoutPlanDay,
    WorkoutPlanExercise,
    WorkoutSession,
    WorkoutSessionExercise,
    WorkoutSet,
)
from ..schemas import WorkoutSessionCompleteInput, WorkoutSessionCreateInput
from .auth import get_authenticated_user


router = APIRouter(prefix="/api/workouts/sessions", tags=["workouts"])


def _session_query(user_id: int):
    return (
        select(WorkoutSession)
        .options(
            selectinload(WorkoutSession.exercises)
            .selectinload(WorkoutSessionExercise.exercise),
            selectinload(WorkoutSession.exercises)
            .selectinload(WorkoutSessionExercise.sets),
        )
        .where(WorkoutSession.user_id == user_id)
    )


def _session_payload(session: WorkoutSession) -> dict:
    exercises = []
    volume = 0.0
    for item in session.exercises:
        sets = [
            {
                "id": workout_set.id,
                "set_number": workout_set.set_number,
                "reps": workout_set.reps,
                "weight_kg": workout_set.weight_kg,
                "completed": workout_set.completed,
            }
            for workout_set in item.sets
        ]
        volume += sum(workout_set["reps"] * workout_set["weight_kg"] for workout_set in sets)
        exercises.append(
            {
                "exercise_id": item.exercise_id,
                "position": item.position,
                "exercise": {
                    "id": item.exercise.id,
                    "name": item.exercise.name,
                    "primary_muscles": item.exercise.primary_muscles,
                },
                "sets": sets,
            }
        )
    return {
        "id": session.id,
        "plan_id": session.plan_id,
        "title": session.title,
        "started_at": session.started_at,
        "completed_at": session.completed_at,
        "duration_seconds": session.duration_seconds,
        "notes": session.notes,
        "volume_kg": round(volume, 2),
        "exercises": exercises,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def start_workout(
    payload: WorkoutSessionCreateInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    plan = db.scalar(
        select(WorkoutPlan)
        .options(
            selectinload(WorkoutPlan.days)
            .selectinload(WorkoutPlanDay.exercises)
        )
        .where(WorkoutPlan.id == payload.plan_id, WorkoutPlan.user_id == user.id)
    )
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout plan not found")
    day = next((item for item in plan.days if item.day_index == payload.day_index), None)
    if day is None or not day.exercises:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Selected plan day has no exercises")

    session = WorkoutSession(
        user_id=user.id,
        plan_id=plan.id,
        title=day.focus,
        exercises=[
            WorkoutSessionExercise(exercise_id=item.exercise_id, position=item.position)
            for item in day.exercises
        ],
    )
    db.add(session)
    db.commit()
    saved = db.scalar(_session_query(user.id).where(WorkoutSession.id == session.id))
    return _session_payload(saved)


@router.get("")
def list_workouts(
    limit: int = Query(default=30, ge=1, le=100),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    sessions = db.scalars(
        _session_query(user.id).order_by(WorkoutSession.started_at.desc()).limit(limit)
    ).all()
    return [_session_payload(session) for session in sessions]


@router.get("/{session_id}")
def get_workout(
    session_id: int,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    session = db.scalar(_session_query(user.id).where(WorkoutSession.id == session_id))
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout session not found")
    return _session_payload(session)


@router.post("/{session_id}/complete")
def complete_workout(
    session_id: int,
    payload: WorkoutSessionCompleteInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    session = db.scalar(_session_query(user.id).where(WorkoutSession.id == session_id))
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout session not found")
    if session.completed_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Workout session is already complete")

    exercise_ids = [item.exercise_id for item in payload.exercises]
    if len(exercise_ids) != len(set(exercise_ids)):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Each exercise may be submitted only once")
    session_exercises = {item.exercise_id: item for item in session.exercises}
    if any(exercise_id not in session_exercises for exercise_id in exercise_ids):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Submitted exercise is not part of this session")

    for exercise_result in payload.exercises:
        session_exercise = session_exercises[exercise_result.exercise_id]
        for set_number, set_result in enumerate(exercise_result.sets, start=1):
            session_exercise.sets.append(
                WorkoutSet(
                    set_number=set_number,
                    reps=set_result.reps,
                    weight_kg=set_result.weight_kg,
                    completed=True,
                )
            )

    session.duration_seconds = payload.duration_seconds
    session.notes = payload.notes.strip() if payload.notes else None
    session.completed_at = datetime.now(timezone.utc)
    db.commit()
    saved = db.scalar(_session_query(user.id).where(WorkoutSession.id == session.id))
    return _session_payload(saved)
