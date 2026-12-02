from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class RegistrationInput(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("display_name")
    @classmethod
    def normalize_display_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Name must contain at least one non-space character")
        return normalized


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    display_name: str
    created_at: datetime


class UserProfileInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    age: int = Field(ge=13, le=120)
    height_cm: float = Field(ge=100, le=250)
    weight_kg: float = Field(ge=25, le=400)
    fitness_goal: str = Field(pattern="^(muscle_gain|fat_loss|maintenance|general_fitness|strength|endurance)$")
    experience_level: str = Field(pattern="^(beginner|intermediate|expert)$")
    workouts_per_week: int = Field(ge=1, le=7)
    available_equipment: list[str] = Field(default_factory=list, max_length=11)

    @field_validator("available_equipment")
    @classmethod
    def validate_equipment(cls, values: list[str]) -> list[str]:
        allowed = {
            "barbell", "dumbbell", "cable", "machine", "kettlebells", "bands",
            "body only", "medicine ball", "exercise ball", "foam roll", "e-z curl bar",
        }
        normalized = list(dict.fromkeys(value.strip().casefold() for value in values))
        if any(value not in allowed for value in normalized):
            raise ValueError("Select equipment options from the supported list")
        return normalized


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    age: int
    height_cm: float
    weight_kg: float
    fitness_goal: str
    experience_level: str
    workouts_per_week: int
    available_equipment: list[str]
    created_at: datetime
    updated_at: datetime


class ExerciseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    level: str
    equipment: str | None
    primary_muscles: list[str]
    secondary_muscles: list[str]
    instructions: list[str]
    category: str
    images: list[str]


class WorkoutPlanExerciseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    position: int
    sets: int
    reps_min: int
    reps_max: int
    rest_seconds: int
    exercise: ExerciseResponse


class WorkoutPlanDayResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    day_index: int
    focus: str
    exercises: list[WorkoutPlanExerciseResponse]


class WorkoutPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    fitness_goal: str
    experience_level: str
    workouts_per_week: int
    profile_snapshot: dict
    created_at: datetime
    days: list[WorkoutPlanDayResponse]


class WorkoutPlanExerciseInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exercise_id: str = Field(min_length=1, max_length=120)
    sets: int = Field(ge=1, le=12)
    reps_min: int = Field(ge=1, le=100)
    reps_max: int = Field(ge=1, le=100)
    rest_seconds: int = Field(ge=0, le=900)

    @model_validator(mode="after")
    def validate_repetition_range(self):
        if self.reps_max < self.reps_min:
            raise ValueError("Maximum repetitions must be at least minimum repetitions")
        return self


class WorkoutPlanDayInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    day_index: int = Field(ge=0, le=6)
    focus: str = Field(min_length=1, max_length=80)
    exercises: list[WorkoutPlanExerciseInput] = Field(min_length=1, max_length=20)

    @field_validator("focus")
    @classmethod
    def normalize_focus(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Workout focus cannot be blank")
        return normalized

    @model_validator(mode="after")
    def validate_unique_exercises(self):
        exercise_ids = [exercise.exercise_id for exercise in self.exercises]
        if len(exercise_ids) != len(set(exercise_ids)):
            raise ValueError("An exercise may only appear once per day")
        return self


class WorkoutPlanUpdateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    days: list[WorkoutPlanDayInput] = Field(min_length=1, max_length=7)

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Plan title cannot be blank")
        return normalized

    @model_validator(mode="after")
    def validate_unique_day_indexes(self):
        day_indexes = [day.day_index for day in self.days]
        if len(day_indexes) != len(set(day_indexes)):
            raise ValueError("Each weekday may only contain one workout")
        return self


class WorkoutSessionCreateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_id: int = Field(gt=0)
    day_index: int = Field(ge=0, le=6)


class WorkoutSetInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    reps: int = Field(ge=1, le=100)
    weight_kg: float = Field(ge=0, le=500)


class WorkoutSessionExerciseInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exercise_id: str = Field(min_length=1, max_length=120)
    sets: list[WorkoutSetInput] = Field(min_length=1, max_length=30)


class WorkoutSessionCompleteInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    duration_seconds: int = Field(ge=1, le=86400)
    notes: str | None = Field(default=None, max_length=3000)
    exercises: list[WorkoutSessionExerciseInput] = Field(min_length=1, max_length=30)


class FoodItemResponse(BaseModel):
    id: int
    source: str
    name: str
    nutrient_data: dict
    basis_description: str
    basis_confirmed: bool


class FoodLogInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    food_item_id: int = Field(gt=0)
    quantity_g: float = Field(gt=0, le=5000)
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")


class FoodLogUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    quantity_g: float = Field(gt=0, le=5000)
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")


class FoodLogResponse(BaseModel):
    id: int
    quantity_g: float
    meal_type: str
    consumed_at: datetime
    food: FoodItemResponse
    calculated_nutrients: dict | None
    unavailable_reason: str | None


class NutritionSummaryResponse(BaseModel):
    date: str
    entries: list[FoodLogResponse]
    totals: dict[str, float | None]
    calculated: bool
    unavailable_reason: str | None


class WeightHistoryInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    weight_kg: float = Field(ge=25, le=400)
    recorded_at: datetime | None = None


class WeightHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    weight_kg: float
    recorded_at: datetime


class ProgressSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    current_weight_kg: float | None
    first_weight_kg: float | None
    weight_change_kg: float | None
    completed_sessions: int
    workout_goal: int
    consistency_score: int
    weekly_sessions: list[dict]
    history: list[WeightHistoryResponse]


class RecommendationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int | None = None
    category: str
    title: str
    body: str
    evidence: dict
    created_at: datetime | None = None


class UserUpdateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str = Field(min_length=1, max_length=80)

    @field_validator("display_name")
    @classmethod
    def normalize_display_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Name must contain at least one non-space character")
        return normalized