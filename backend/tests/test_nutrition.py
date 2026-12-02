from datetime import datetime, timezone

from sqlalchemy import select

from app.models import FoodItem, FoodLog
from app.services.food_catalog import import_indian_foods


def register(client, email):
    return client.post(
        "/api/auth/register",
        json={"email": email, "display_name": "Nutrition Tester", "password": "valid-nutrition-test-password"},
    )


def import_catalog(client):
    with client.app.state.session_factory() as db:
        imported = import_indian_foods(db)
        total = len(db.scalars(select(FoodItem.id)).all())
    return imported, total


def test_indian_food_import_is_idempotent_and_basis_is_verified(client):
    imported, total = import_catalog(client)
    assert imported == 1014
    assert total == 1014

    second_import, second_total = import_catalog(client)
    assert second_import == 0
    assert second_total == 1014

    assert register(client, "food-search@example.com").status_code == 201
    response = client.get("/api/nutrition/foods", params={"search": "Hot tea"})
    assert response.status_code == 200
    food = response.json()[0]
    assert food["source"] == "indian_foods"
    assert food["basis_confirmed"] is True
    assert "100 g" in food["basis_description"]
    assert food["nutrient_data"]["calories_kcal"] == 16.14


def test_gram_food_log_is_saved_and_nutrients_are_calculated(client):
    import_catalog(client)
    assert register(client, "food-log@example.com").status_code == 201
    food = client.get("/api/nutrition/foods", params={"search": "Hot tea"}).json()[0]

    logged = client.post(
        "/api/nutrition/logs",
        json={"food_item_id": food["id"], "quantity_g": 200, "meal_type": "lunch"},
    )

    assert logged.status_code == 201
    assert logged.json()["quantity_g"] == 200
    assert logged.json()["calculated_nutrients"]["calories_kcal"] == 32.28
    assert logged.json()["calculated_nutrients"]["protein_g"] == 0.78
    assert logged.json()["calculated_nutrients"]["carbohydrates_g"] == 5.16
    assert logged.json()["calculated_nutrients"]["fats_g"] == 1.06
    assert logged.json()["unavailable_reason"] is None

    summary = client.get("/api/nutrition/summary").json()
    assert summary["calculated"] is True
    assert summary["totals"]["calories_kcal"] == 32.28
    assert summary["totals"]["protein_g"] == 0.78
    assert summary["totals"]["carbohydrates_g"] == 5.16
    assert summary["totals"]["fats_g"] == 1.06
    assert summary["entries"][0]["food"]["name"] == "Hot tea (Garam Chai)"

    with client.app.state.session_factory() as db:
        entry = db.scalar(select(FoodLog))
        assert entry.user_id == client.get("/api/auth/me").json()["id"]
        assert entry.quantity_g == 200


def test_food_logs_are_isolated_and_invalid_amounts_are_rejected(client):
    import_catalog(client)
    assert register(client, "food-owner@example.com").status_code == 201
    food = client.get("/api/nutrition/foods", params={"search": "Rice flakes"}).json()[0]
    logged = client.post(
        "/api/nutrition/logs",
        json={"food_item_id": food["id"], "quantity_g": 50, "meal_type": "snack"},
    )
    assert logged.status_code == 201
    log_id = logged.json()["id"]

    other_client = type(client)(client.app)
    try:
        assert register(other_client, "food-outsider@example.com").status_code == 201
        assert other_client.get("/api/nutrition/logs").json() == []
        assert other_client.delete(f"/api/nutrition/logs/{log_id}").status_code == 404
        assert other_client.post(
            "/api/nutrition/logs",
            json={"food_item_id": food["id"], "quantity_g": 0, "meal_type": "snack"},
        ).status_code == 422
    finally:
        other_client.close()


def test_usda_search_reports_missing_food_nutrient_relationships(client):
    assert register(client, "usda-search@example.com").status_code == 201
    response = client.get("/api/nutrition/foods", params={"source": "usda_foundation", "search": "apple"})
    assert response.status_code == 503
    assert "food_nutrient.csv" in response.json()["detail"]


def test_food_log_can_be_updated_and_daily_entries_cleared(client):
    import_catalog(client)
    assert register(client, "food-edit@example.com").status_code == 201
    food = client.get("/api/nutrition/foods", params={"search": "Hot tea"}).json()[0]
    logged = client.post(
        "/api/nutrition/logs",
        json={"food_item_id": food["id"], "quantity_g": 100, "meal_type": "snack"},
    )
    assert logged.status_code == 201
    log_id = logged.json()["id"]

    updated = client.put(
        f"/api/nutrition/logs/{log_id}",
        json={"quantity_g": 250, "meal_type": "breakfast"},
    )
    assert updated.status_code == 200
    assert updated.json()["quantity_g"] == 250
    assert updated.json()["meal_type"] == "breakfast"
    assert updated.json()["calculated_nutrients"]["calories_kcal"] == 40.35

    today = datetime.now(timezone.utc).date().isoformat()
    cleared = client.delete("/api/nutrition/logs", params={"date": today})
    assert cleared.status_code == 204
    assert client.get("/api/nutrition/logs", params={"date": today}).json() == []
