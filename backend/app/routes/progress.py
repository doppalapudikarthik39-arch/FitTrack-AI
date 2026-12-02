from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AIRecommendation, User, UserProfile, WeightHistory, WorkoutSession
from ..schemas import (
    ProgressSummaryResponse,
    RecommendationResponse,
    WeightHistoryInput,
    WeightHistoryResponse,
)
from .auth import get_authenticated_user


router = APIRouter(prefix="", tags=["progress"])


def _coerce_utc(value: datetime | None) -> datetime:
    if value is None:
        return datetime.now(timezone.utc)
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@router.post("/api/progress/weights", response_model=WeightHistoryResponse, status_code=status.HTTP_201_CREATED)
def log_weight(
    payload: WeightHistoryInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    entry = WeightHistory(
        user_id=user.id,
        weight_kg=payload.weight_kg,
        recorded_at=_coerce_utc(payload.recorded_at),
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/api/progress", response_model=ProgressSummaryResponse)
def progress_summary(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    history = db.scalars(
        select(WeightHistory)
        .where(WeightHistory.user_id == user.id)
        .order_by(WeightHistory.recorded_at.asc())
    ).all()

    if history:
        current_weight = float(history[-1].weight_kg)
        first_weight = float(history[0].weight_kg)
        weight_change = round(current_weight - first_weight, 2) if len(history) > 1 else None
    else:
        current_weight = float(profile.weight_kg) if profile else None
        first_weight = current_weight
        weight_change = None

    workout_goal = profile.workouts_per_week if profile else 0
    now = datetime.now(timezone.utc)
    start_of_week = now - timedelta(days=6)
    weekly_sessions = []
    completed_sessions = 0
    for offset in range(7):
        day = start_of_week + timedelta(days=offset)
        day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        session_count = db.scalar(
            select(WorkoutSession.id)
            .where(
                WorkoutSession.user_id == user.id,
                WorkoutSession.completed_at.is_not(None),
                WorkoutSession.completed_at >= day_start,
                WorkoutSession.completed_at < day_end,
            )
            .limit(1)
        )
        weekly_sessions.append({
            "date": day.strftime("%Y-%m-%d"),
            "sessions": 1 if session_count is not None else 0,
        })
        if session_count is not None:
            completed_sessions += 1

    consistency = 0 if workout_goal == 0 else min(100, round((completed_sessions / workout_goal) * 100))
    return {
        "current_weight_kg": current_weight,
        "first_weight_kg": first_weight,
        "weight_change_kg": weight_change,
        "completed_sessions": completed_sessions,
        "workout_goal": workout_goal,
        "consistency_score": consistency,
        "weekly_sessions": weekly_sessions,
        "history": [
            {"id": item.id, "user_id": item.user_id, "weight_kg": item.weight_kg, "recorded_at": item.recorded_at}
            for item in history
        ],
    }


@router.get("/api/recommendations", response_model=list[RecommendationResponse])
def get_recommendations(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if profile is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Save your profile before viewing AI recommendations")

    history = db.scalars(
        select(WeightHistory)
        .where(WeightHistory.user_id == user.id)
        .order_by(WeightHistory.recorded_at.asc())
    ).all()
    recent = db.scalars(
        select(WorkoutSession)
        .where(WorkoutSession.user_id == user.id, WorkoutSession.completed_at.is_not(None))
        .order_by(WorkoutSession.completed_at.desc())
        .limit(10)
    ).all()

    current_weight = float(history[-1].weight_kg) if history else float(profile.weight_kg)
    goal = profile.fitness_goal
    target_sessions = max(1, profile.workouts_per_week)
    completed_recent = len(recent)
    recommendations: list[dict] = []

    if goal in {"fat_loss", "general_fitness"}:
        recommendations.append(
            {
                "category": "nutrition",
                "title": "Prioritize protein consistency",
                "body": "Keep your meals steady across the day to support training quality and recovery without overcompensating at dinner.",
                "evidence": {"weight_kg": round(current_weight, 2), "goal": goal, "sessions_logged": completed_recent},
            }
        )
    if goal == "muscle_gain":
        recommendations.append(
            {
                "category": "recovery",
                "title": "Add a little more recovery",
                "body": "Your current plan suggests higher output. Aim for one extra rest day or lighter conditioning block to keep your progress sustainable.",
                "evidence": {"goal": goal, "workouts_per_week": profile.workouts_per_week},
            }
        )
    if completed_recent < target_sessions:
        recommendations.append(
            {
                "category": "consistency",
                "title": "Protect your training rhythm",
                "body": "You are below your planned weekly frequency. Scheduling one short session early this week will keep momentum strong.",
                "evidence": {"planned_sessions": target_sessions, "completed_sessions": completed_recent},
            }
        )
    else:
        recommendations.append(
            {
                "category": "consistency",
                "title": "Consistency is working",
                "body": "You are meeting your planned weekly training frequency. Keep the baseline sessions predictable and let the workload build gradually.",
                "evidence": {"planned_sessions": target_sessions, "completed_sessions": completed_recent},
            }
        )

    if not history:
        recommendations.insert(
            0,
            {
                "category": "tracking",
                "title": "Log your first weigh-in",
                "body": "Recording one body-weight check-in now gives FitTrack a baseline for trend analysis and recovery coaching.",
                "evidence": {"goal": goal, "current_weight_kg": round(current_weight, 2)},
            },
        )

    saved = []
    for recommendation in recommendations:
        entry = AIRecommendation(
            user_id=user.id,
            category=recommendation["category"],
            title=recommendation["title"],
            body=recommendation["body"],
            evidence=recommendation["evidence"],
        )
        db.add(entry)
        db.flush()
        saved.append(
            {
                "id": entry.id,
                "category": entry.category,
                "title": entry.title,
                "body": entry.body,
                "evidence": entry.evidence,
                "created_at": entry.created_at,
            }
        )
    db.commit()
    return saved
