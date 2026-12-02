from sqlalchemy import select

from app.models import Exercise, WorkoutPlan
from app.models import WorkoutSession
from app.services.exercise_catalog import import_missing_exercises


PROFILE = {
    "age": 28,
    "height_cm": 178,
    "weight_kg": 75,
    "fitness_goal": "muscle_gain",
    "experience_level": "intermediate",
    "workouts_per_week": 4,
}


def register(client, email):
    return client.post(
        "/api/auth/register",
        json={"email": email, "display_name": "Plan Tester", "password": "valid-workout-test-password"},
    )


def import_catalog(client):
    with client.app.state.session_factory() as db:
        count = import_missing_exercises(db)
        total = len(db.scalars(select(Exercise.id)).all())
    return count, total


def test_exercise_search_uses_imported_dataset(client):
    imported, total = import_catalog(client)
    assert imported == 876
    assert total == 876
    assert register(client, "exercise-search@example.com").status_code == 201

    response = client.get("/api/exercises", params={"search": "Barbell Deadlift"})

    assert response.status_code == 200
    assert response.json()[0]["id"] == "Barbell_Deadlift"
    assert response.json()[0]["primary_muscles"] == ["lower back"]
    assert response.json()[0]["instructions"]


def test_plan_generation_uses_saved_profile_and_persists_dataset_exercises(client):
    import_catalog(client)
    assert register(client, "plan-owner@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200

    response = client.post("/api/plans/generate")

    assert response.status_code == 201
    plan = response.json()
    assert plan["fitness_goal"] == "muscle_gain"
    assert plan["profile_snapshot"]["height_cm"] == PROFILE["height_cm"]
    assert plan["profile_snapshot"]["weight_kg"] == PROFILE["weight_kg"]
    assert plan["profile_snapshot"]["bmi_context"] > 0
    assert len(plan["days"]) == PROFILE["workouts_per_week"]
    assert sum(len(day["exercises"]) for day in plan["days"]) >= 12
    assert all(
        scheduled["exercise"]["instructions"]
        and scheduled["sets"] > 0
        and scheduled["reps_max"] >= scheduled["reps_min"]
        and scheduled["rest_seconds"] > 0
        for day in plan["days"]
        for scheduled in day["exercises"]
    )

    with client.app.state.session_factory() as db:
        assert len(db.scalars(select(WorkoutPlan).where(WorkoutPlan.user_id == plan_owner_id(client))).all()) == 1


def plan_owner_id(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 200
    return response.json()["id"]


def test_plan_list_and_detail_are_scoped_to_authenticated_owner(client):
    import_catalog(client)
    assert register(client, "first-plan-owner@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    plan = client.post("/api/plans/generate").json()
    plan_id = plan["id"]

    other_client = type(client)(client.app)
    try:
        assert register(other_client, "second-plan-owner@example.com").status_code == 201
        assert other_client.get("/api/plans").json() == []
        assert other_client.get(f"/api/plans/{plan_id}").status_code == 404
        valid_update = {
            "title": "Hijack",
            "days": [{
                "day_index": day["day_index"],
                "focus": day["focus"],
                "exercises": [{
                    "exercise_id": item["exercise"]["id"],
                    "sets": item["sets"],
                    "reps_min": item["reps_min"],
                    "reps_max": item["reps_max"],
                    "rest_seconds": item["rest_seconds"],
                } for item in day["exercises"]],
            } for day in plan["days"]],
        }
        assert other_client.put(f"/api/plans/{plan_id}", json=valid_update).status_code == 404
        assert other_client.delete(f"/api/plans/{plan_id}").status_code == 404
    finally:
        other_client.close()

    assert client.get(f"/api/plans/{plan_id}").status_code == 200
    assert client.get("/api/plans").json()[0]["id"] == plan_id


def test_plan_generation_requires_saved_profile(client):
    import_catalog(client)
    assert register(client, "missing-plan-profile@example.com").status_code == 201

    assert client.post("/api/plans/generate").status_code == 409


def test_plan_edit_persists_day_and_exercise_prescriptions(client):
    import_catalog(client)
    assert register(client, "plan-edit@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    plan = client.post("/api/plans/generate").json()
    days = [{
        "day_index": day["day_index"],
        "focus": "Edited focus" if day["day_index"] == 0 else day["focus"],
        "exercises": [{
            "exercise_id": item["exercise"]["id"],
            "sets": 4 if day["day_index"] == 0 and item["position"] == 0 else item["sets"],
            "reps_min": 6 if day["day_index"] == 0 and item["position"] == 0 else item["reps_min"],
            "reps_max": 10 if day["day_index"] == 0 and item["position"] == 0 else item["reps_max"],
            "rest_seconds": 150 if day["day_index"] == 0 and item["position"] == 0 else item["rest_seconds"],
        } for item in day["exercises"]],
    } for day in plan["days"]]

    updated = client.put(f"/api/plans/{plan['id']}", json={"title": "Edited plan", "days": days})

    assert updated.status_code == 200
    assert updated.json()["title"] == "Edited plan"
    assert updated.json()["days"][0]["focus"] == "Edited focus"
    first_exercise = updated.json()["days"][0]["exercises"][0]
    assert (first_exercise["sets"], first_exercise["reps_min"], first_exercise["reps_max"], first_exercise["rest_seconds"]) == (4, 6, 10, 150)

    invalid = {"title": "Invalid", "days": [{
        **days[0],
        "exercises": [{**days[0]["exercises"][0], "reps_min": 12, "reps_max": 8}],
    }]}
    assert client.put(f"/api/plans/{plan['id']}", json=invalid).status_code == 422


def test_regenerated_plan_prefers_exercises_not_in_latest_plan(client):
    import_catalog(client)
    assert register(client, "plan-regenerate@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    first = client.post("/api/plans/generate").json()
    second = client.post("/api/plans/generate").json()
    first_ids = {item["exercise"]["id"] for day in first["days"] for item in day["exercises"]}
    second_ids = {item["exercise"]["id"] for day in second["days"] for item in day["exercises"]}

    assert len(client.get("/api/plans").json()) == 2
    assert second_ids - first_ids
    assert len(second_ids & first_ids) < len(second_ids)


def test_plan_equipment_uses_saved_profile_preferences(client):
    import_catalog(client)
    assert register(client, "plan-equipment@example.com").status_code == 201
    profile = {**PROFILE, "available_equipment": ["body only"]}
    assert client.put("/api/profile", json=profile).status_code == 200

    generated = client.post("/api/plans/generate")

    assert generated.status_code == 201
    assert all(
        item["exercise"]["equipment"] == "body only"
        for day in generated.json()["days"]
        for item in day["exercises"]
    )


def test_deleting_plan_preserves_completed_workout_history(client):
    import_catalog(client)
    assert register(client, "plan-delete@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    plan = client.post("/api/plans/generate").json()
    started = client.post("/api/workouts/sessions", json={"plan_id": plan["id"], "day_index": 0}).json()
    first_exercise_id = started["exercises"][0]["exercise_id"]
    completed = client.post(
        f"/api/workouts/sessions/{started['id']}/complete",
        json={
            "duration_seconds": 900,
            "exercises": [{"exercise_id": first_exercise_id, "sets": [{"reps": 8, "weight_kg": 25}]}],
        },
    )
    assert completed.status_code == 200

    deleted = client.delete(f"/api/plans/{plan['id']}")

    assert deleted.status_code == 204
    assert client.get("/api/plans").json() == []
    sessions = client.get("/api/workouts/sessions").json()
    assert len(sessions) == 1
    assert sessions[0]["id"] == started["id"]
    assert sessions[0]["completed_at"] is not None
    assert sessions[0]["volume_kg"] == 200
    assert sessions[0]["plan_id"] is None


def test_workout_session_saves_sets_and_volume_for_owner_only(client):
    import_catalog(client)
    assert register(client, "session-owner@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    plan = client.post("/api/plans/generate").json()
    scheduled_exercise_id = plan["days"][0]["exercises"][0]["exercise"]["id"]

    started = client.post("/api/workouts/sessions", json={"plan_id": plan["id"], "day_index": 0})
    assert started.status_code == 201
    session_id = started.json()["id"]
    assert started.json()["completed_at"] is None
    assert len(started.json()["exercises"]) > 0

    completed = client.post(
        f"/api/workouts/sessions/{session_id}/complete",
        json={
            "duration_seconds": 2400,
            "notes": "Felt controlled",
            "exercises": [{
                "exercise_id": scheduled_exercise_id,
                "sets": [
                    {"reps": 8, "weight_kg": 40},
                    {"reps": 8, "weight_kg": 40},
                    {"reps": 10, "weight_kg": 42.5},
                ],
            }],
        },
    )
    assert completed.status_code == 200
    assert completed.json()["duration_seconds"] == 2400
    assert completed.json()["volume_kg"] == 1065
    assert [item["set_number"] for item in completed.json()["exercises"][0]["sets"]] == [1, 2, 3]
    assert client.get("/api/workouts/sessions").json()[0]["id"] == session_id

    with client.app.state.session_factory() as db:
        assert db.get(WorkoutSession, session_id).completed_at is not None

    other_client = type(client)(client.app)
    try:
        assert register(other_client, "session-outsider@example.com").status_code == 201
        assert other_client.get("/api/workouts/sessions").json() == []
        assert other_client.get(f"/api/workouts/sessions/{session_id}").status_code == 404
        assert other_client.post(
            f"/api/workouts/sessions/{session_id}/complete",
            json={
                "duration_seconds": 60,
                "exercises": [{"exercise_id": scheduled_exercise_id, "sets": [{"reps": 8, "weight_kg": 40}]}],
            },
        ).status_code == 404
    finally:
        other_client.close()


def test_workout_session_rejects_invalid_set_values(client):
    import_catalog(client)
    assert register(client, "session-validation@example.com").status_code == 201
    assert client.put("/api/profile", json=PROFILE).status_code == 200
    plan = client.post("/api/plans/generate").json()
    started = client.post("/api/workouts/sessions", json={"plan_id": plan["id"], "day_index": 0})
    exercise_id = started.json()["exercises"][0]["exercise_id"]

    invalid = client.post(
        f"/api/workouts/sessions/{started.json()['id']}/complete",
        json={
            "duration_seconds": 60,
            "exercises": [{"exercise_id": exercise_id, "sets": [{"reps": 8, "weight_kg": 501}]}],
        },
    )

    assert invalid.status_code == 422
