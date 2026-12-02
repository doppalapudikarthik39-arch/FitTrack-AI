from fastapi.testclient import TestClient

PROFILE = {
    "age": 31,
    "height_cm": 172.5,
    "weight_kg": 69.5,
    "fitness_goal": "fat_loss",
    "experience_level": "intermediate",
    "workouts_per_week": 4,
}


def register(client: TestClient, email: str):
    return client.post(
        "/api/auth/register",
        json={"email": email, "display_name": "Progress Tester", "password": "valid-progress-test-password"},
    )


def test_weight_history_is_saved_and_progress_summary_is_calculated(client: TestClient):
    register(client, "progress@example.com")
    assert client.put("/api/profile", json=PROFILE).status_code == 200

    saved = client.post("/api/progress/weights", json={"weight_kg": 69.5, "recorded_at": "2026-07-01T09:00:00Z"})
    assert saved.status_code == 201
    assert saved.json()["weight_kg"] == 69.5

    second = client.post("/api/progress/weights", json={"weight_kg": 68.8, "recorded_at": "2026-07-08T09:00:00Z"})
    assert second.status_code == 201
    assert second.json()["weight_kg"] == 68.8

    summary = client.get("/api/progress")
    assert summary.status_code == 200
    payload = summary.json()
    assert payload["current_weight_kg"] == 68.8
    assert payload["weight_change_kg"] == -0.7
    assert payload["history"][-1]["weight_kg"] == 68.8


def test_recommendations_are_generated_for_the_authenticated_user(client: TestClient):
    register(client, "recommendations@example.com")
    assert client.put("/api/profile", json=PROFILE).status_code == 200

    response = client.get("/api/recommendations")
    assert response.status_code == 200
    recommendations = response.json()
    assert isinstance(recommendations, list)
    assert recommendations
    first = recommendations[0]
    assert "title" in first
    assert "body" in first
    assert "category" in first


def test_weight_comparison_requires_two_real_history_entries(client: TestClient):
    register(client, "single-weight@example.com")
    assert client.put("/api/profile", json=PROFILE).status_code == 200

    without_history = client.get("/api/progress").json()
    assert without_history["current_weight_kg"] == PROFILE["weight_kg"]
    assert without_history["weight_change_kg"] is None

    saved = client.post("/api/progress/weights", json={"weight_kg": 68.9})
    assert saved.status_code == 201
    one_entry = client.get("/api/progress").json()
    assert one_entry["weight_change_kg"] is None
