from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import (
    Exercise,
    User,
    UserProfile,
    WorkoutPlan,
    WorkoutPlanDay,
    WorkoutPlanExercise,
    WorkoutSession,
)
from ..schemas import ExerciseResponse, WorkoutPlanDayInput, WorkoutPlanResponse, WorkoutPlanUpdateInput
from .auth import get_authenticated_user


router = APIRouter(prefix="/api", tags=["workouts"])

LEVEL_RANK = {"beginner": 0, "intermediate": 1, "expert": 2}
STRENGTH_CATEGORIES = {"strength", "powerlifting", "olympic weightlifting", "strongman"}
SPLITS = {
    1: [("Full body", ["chest", "middle back", "quadriceps", "hamstrings", "shoulders"])],
    2: [
        ("Full body A", ["chest", "quadriceps", "middle back", "shoulders", "abdominals"]),
        ("Full body B", ["hamstrings", "glutes", "lats", "chest", "abdominals"]),
    ],
    3: [
        ("Full body A", ["quadriceps", "chest", "middle back", "shoulders", "abdominals"]),
        ("Full body B", ["hamstrings", "lats", "chest", "glutes", "abdominals"]),
        ("Full body C", ["glutes", "shoulders", "middle back", "quadriceps", "abdominals"]),
    ],
    4: [
        ("Upper body", ["chest", "lats", "middle back", "shoulders", "biceps", "triceps"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves", "abdominals"]),
        ("Upper body", ["chest", "middle back", "shoulders", "biceps", "triceps"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves", "abdominals"]),
    ],
    5: [
        ("Push", ["chest", "shoulders", "triceps"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves"]),
        ("Pull", ["lats", "middle back", "biceps", "forearms"]),
        ("Upper body", ["chest", "shoulders", "middle back", "triceps"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "abdominals"]),
    ],
    6: [
        ("Push", ["chest", "shoulders", "triceps"]),
        ("Pull", ["lats", "middle back", "biceps", "forearms"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves"]),
        ("Push", ["chest", "shoulders", "triceps"]),
        ("Pull", ["lats", "middle back", "biceps", "forearms"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves"]),
    ],
    7: [
        ("Push", ["chest", "shoulders", "triceps"]),
        ("Pull", ["lats", "middle back", "biceps", "forearms"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves"]),
        ("Push", ["chest", "shoulders", "triceps"]),
        ("Pull", ["lats", "middle back", "biceps", "forearms"]),
        ("Lower body", ["quadriceps", "hamstrings", "glutes", "calves"]),
        ("Mobility and light conditioning", ["abdominals", "lower back", "calves"]),
    ],
}


def _plan_query(user_id: int):
    return (
        select(WorkoutPlan)
        .options(
            selectinload(WorkoutPlan.days)
            .selectinload(WorkoutPlanDay.exercises)
            .selectinload(WorkoutPlanExercise.exercise)
        )
        .where(WorkoutPlan.user_id == user_id)
    )


def _choose_exercises(
    available: list[Exercise],
    targets: list[str],
    experience_level: str,
    used_ids: set[str],
    count: int,
    avoid_ids: set[str] | None = None,
) -> list[Exercise]:
    max_level = LEVEL_RANK[experience_level]
    candidates = [
        exercise
        for exercise in available
        if exercise.category in STRENGTH_CATEGORIES
        and LEVEL_RANK.get(exercise.level, max_level + 1) <= max_level
    ]
    chosen = []
    for muscle in targets:
        matching = [
            exercise
            for exercise in candidates
            if exercise.id not in used_ids
            and (muscle in exercise.primary_muscles or muscle in exercise.secondary_muscles)
        ]
        avoid_ids = avoid_ids or set()
        fresh_matches = [exercise for exercise in matching if exercise.id not in avoid_ids]
        if fresh_matches:
            matching = fresh_matches
        matching.sort(
            key=lambda exercise: (
                0 if muscle in exercise.primary_muscles else 1,
                LEVEL_RANK.get(exercise.level, 2),
                exercise.name.casefold(),
            )
        )
        if matching:
            exercise = matching[0]
            chosen.append(exercise)
            used_ids.add(exercise.id)
        if len(chosen) >= count:
            break
    return chosen


def _exercise_prescription(profile: UserProfile, exercise: Exercise) -> tuple[int, int, int, int]:
    sets = {"beginner": 2, "intermediate": 3, "expert": 4}[profile.experience_level]
    if profile.age < 18 or profile.age >= 60:
        sets = min(sets, 2)

    if profile.fitness_goal == "muscle_gain":
        reps_min, reps_max = 8, 12
    elif profile.fitness_goal == "fat_loss":
        reps_min, reps_max = 10, 15
    elif profile.fitness_goal == "strength":
        reps_min, reps_max = 3, 6
    elif profile.fitness_goal == "endurance":
        reps_min, reps_max = 12, 20
    else:
        reps_min, reps_max = 8, 12

    rest_seconds = 120 if exercise.mechanic == "compound" else 75
    return sets, reps_min, reps_max, rest_seconds


@router.get("/exercises", response_model=list[ExerciseResponse])
def search_exercises(
    search: str = Query(default="", max_length=120),
    muscle: str | None = Query(default=None, max_length=40),
    limit: int = Query(default=30, ge=1, le=100),
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    del user
    query = select(Exercise)
    if search.strip():
        query = query.where(Exercise.name.ilike(f"%{search.strip()}%"))
    exercises = db.scalars(query.order_by(Exercise.name).limit(limit * 3)).all()
    if muscle:
        muscle_key = muscle.strip().casefold()
        exercises = [
            exercise
            for exercise in exercises
            if muscle_key in [item.casefold() for item in exercise.primary_muscles]
            or muscle_key in [item.casefold() for item in exercise.secondary_muscles]
        ]
    return exercises[:limit]


@router.post("/plans/generate", response_model=WorkoutPlanResponse, status_code=status.HTTP_201_CREATED)
def generate_plan(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if profile is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Save your profile before generating a plan")

    available = db.scalars(select(Exercise).order_by(Exercise.name)).all()
    if not available:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Exercise catalog is not available")

    equipment = set(profile.available_equipment or [])
    if equipment:
        available = [
            exercise for exercise in available
            if (exercise.equipment or "").casefold() in equipment
        ]
        if not available:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="No exercises match your available equipment")

    previous_plan = db.scalar(_plan_query(user.id).order_by(WorkoutPlan.created_at.desc()))
    avoid_ids = {
        exercise.exercise_id
        for day in previous_plan.days
        for exercise in day.exercises
    } if previous_plan else set()

    bmi = round(profile.weight_kg / ((profile.height_cm / 100) ** 2), 1)
    plan = WorkoutPlan(
        user_id=user.id,
        title=f"{profile.fitness_goal.replace('_', ' ').title()} · {profile.workouts_per_week}-day plan",
        fitness_goal=profile.fitness_goal,
        experience_level=profile.experience_level,
        workouts_per_week=profile.workouts_per_week,
        profile_snapshot={
            "age": profile.age,
            "height_cm": profile.height_cm,
            "weight_kg": profile.weight_kg,
            "bmi_context": bmi,
            "fitness_goal": profile.fitness_goal,
            "experience_level": profile.experience_level,
            "workouts_per_week": profile.workouts_per_week,
        },
    )

    used_ids: set[str] = set()
    schedule = SPLITS[profile.workouts_per_week]
    for day_index, (focus, targets) in enumerate(schedule):
        day = WorkoutPlanDay(day_index=day_index, focus=focus)
        chosen = _choose_exercises(
            available,
            targets,
            profile.experience_level,
            used_ids,
            count=min(5, len(targets)),
            avoid_ids=avoid_ids,
        )
        for position, exercise in enumerate(chosen):
            sets, reps_min, reps_max, rest_seconds = _exercise_prescription(profile, exercise)
            day.exercises.append(
                WorkoutPlanExercise(
                    exercise_id=exercise.id,
                    position=position,
                    sets=sets,
                    reps_min=reps_min,
                    reps_max=reps_max,
                    rest_seconds=rest_seconds,
                )
            )
        plan.days.append(day)

    if not any(day.exercises for day in plan.days):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="No eligible exercises matched this profile")

    db.add(plan)
    db.commit()
    saved = db.scalar(_plan_query(user.id).where(WorkoutPlan.id == plan.id))
    return saved


@router.get("/plans", response_model=list[WorkoutPlanResponse])
def list_plans(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    return db.scalars(_plan_query(user.id).order_by(WorkoutPlan.created_at.desc())).all()


@router.get("/plans/{plan_id}", response_model=WorkoutPlanResponse)
def get_plan(
    plan_id: int,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    plan = db.scalar(_plan_query(user.id).where(WorkoutPlan.id == plan_id))
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout plan not found")
    return plan


@router.put("/plans/{plan_id}", response_model=WorkoutPlanResponse)
def update_plan(
    plan_id: int,
    payload: WorkoutPlanUpdateInput,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    plan = db.scalar(_plan_query(user.id).where(WorkoutPlan.id == plan_id))
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout plan not found")

    exercise_ids = {
        item.exercise_id
        for day in payload.days
        for item in day.exercises
    }
    existing_ids = set(db.scalars(select(Exercise.id).where(Exercise.id.in_(exercise_ids))).all())
    if existing_ids != exercise_ids:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Plan contains an unknown exercise")

    plan.title = payload.title
    plan.workouts_per_week = len(payload.days)
    plan.days = [
        WorkoutPlanDay(
            day_index=day.day_index,
            focus=day.focus,
            exercises=[
                WorkoutPlanExercise(
                    exercise_id=item.exercise_id,
                    position=position,
                    sets=item.sets,
                    reps_min=item.reps_min,
                    reps_max=item.reps_max,
                    rest_seconds=item.rest_seconds,
                )
                for position, item in enumerate(day.exercises)
            ],
        )
        for day in sorted(payload.days, key=lambda item: item.day_index)
    ]
    db.commit()
    return db.scalar(_plan_query(user.id).where(WorkoutPlan.id == plan.id))


@router.delete("/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(
    plan_id: int,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    plan = db.scalar(select(WorkoutPlan).where(WorkoutPlan.id == plan_id, WorkoutPlan.user_id == user.id))
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout plan not found")
    db.query(WorkoutSession).filter(
        WorkoutSession.plan_id == plan.id,
        WorkoutSession.user_id == user.id,
    ).update({WorkoutSession.plan_id: None}, synchronize_session=False)
    db.delete(plan)
    db.commit()
