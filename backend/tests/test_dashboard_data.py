from datetime import date, datetime

from sqlalchemy import select

from app.models import FoodItem
from app.services.food_catalog import import_indian_foods


PROFILE = {
    "age": 21,
    "height_cm": 175,
    "weight_kg": 63,
    "fitness_goal": "general_fitness",
    "experience_level": "beginner",
    "workouts_per_week": 3,
}


def register(client):
    return client.post(
        "/api/auth/register",
        json={"email": "dashboard-data@example.com", "display_name": "Dashboard Tester", "password": "valid-dashboard-test-password"},
    )


def local_date_params():
    utc_offset = datetime.now().astimezone().utcoffset()
    timezone_offset_minutes = 0 if utc_offset is None else -int(utc_offset.total_seconds() // 60)
    return {"date": date.today().isoformat(), "timezone_offset_minutes": timezone_offset_minutes}


def test_dashboard_sources_match_saved_profile_weight_history_and_nutrition(client):
    assert register(client).status_code == 201
    saved_profile = client.put("/api/profile", json=PROFILE)
    assert saved_profile.status_code == 200

    with client.app.state.session_factory() as db:
        import_indian_foods(db)
        tea = db.scalar(select(FoodItem).where(FoodItem.name == "Hot tea (Garam Chai)"))
        assert tea is not None

    logged = client.post(
        "/api/nutrition/logs",
        json={"food_item_id": tea.id, "quantity_g": 200, "meal_type": "breakfast"},
    )
    assert logged.status_code == 201
    assert client.post(
        "/api/progress/weights",
        json={"weight_kg": 62.5, "recorded_at": "2026-11-14T09:00:00Z"},
    ).status_code == 201

    profile = client.get("/api/profile").json()
    progress = client.get("/api/progress").json()
    nutrition = client.get("/api/nutrition/summary", params=local_date_params()).json()

    assert {key: profile[key] for key in PROFILE} == PROFILE
    assert progress["current_weight_kg"] == 62.5
    assert round(progress["current_weight_kg"] / ((profile["height_cm"] / 100) ** 2), 1) == 20.4
    assert nutrition["calculated"] is True
    assert nutrition["totals"] == {
        "calories_kcal": 32.28,
        "protein_g": 0.78,
        "carbohydrates_g": 5.16,
        "fats_g": 1.06,
    }


def test_empty_nutrition_summary_has_no_entries_or_invented_intake(client):
    assert register(client).status_code == 201

    nutrition = client.get("/api/nutrition/summary", params=local_date_params()).json()

    assert nutrition["entries"] == []
    assert nutrition["calculated"] is True
    assert nutrition["totals"] == {
        "calories_kcal": 0.0,
        "protein_g": 0.0,
        "carbohydrates_g": 0.0,
        "fats_g": 0.0,
    }