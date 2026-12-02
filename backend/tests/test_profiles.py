import json

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database import build_engine, ensure_profile_equipment_column
from app.main import create_app
from app.models import UserProfile, WeightHistory


PROFILE = {
    "age": 31,
    "height_cm": 172.5,
    "weight_kg": 68.4,
    "fitness_goal": "general_fitness",
    "experience_level": "beginner",
    "workouts_per_week": 3,
    "available_equipment": ["dumbbell", "bands"],
}


def register(client, email):
    return client.post(
        "/api/auth/register",
        json={"email": email, "display_name": "Profile Tester", "password": "valid-profile-test-password"},
    )


def test_profile_requires_authenticated_user(client):
    assert client.get("/api/profile").status_code == 401
    assert client.put("/api/profile", json=PROFILE).status_code == 401


def test_legacy_auth_cookie_is_upgraded_for_profile_access(client):
    registration = register(client, "legacy-cookie@example.com")
    assert registration.status_code == 201
    token = client.cookies.get("fittrack_session")
    client.cookies.clear()
    client.cookies.set("fittrack_session", token, path="/api/auth")

    current_user = client.get("/api/auth/me")

    assert current_user.status_code == 200
    cookies = current_user.headers.get_list("set-cookie")
    assert any("path=/api;" in cookie.lower() for cookie in cookies)
    assert any("path=/api/auth;" in cookie.lower() and "max-age=0" in cookie.lower() for cookie in cookies)
    assert client.put("/api/profile", json=PROFILE).status_code == 200


def test_user_can_create_retrieve_and_update_profile(client):
    assert register(client, "first-profile@example.com").status_code == 201
    assert client.get("/api/profile").status_code == 200
    assert client.get("/api/profile").json() is None

    created = client.put("/api/profile", json=PROFILE)
    assert created.status_code == 200
    assert created.json()["age"] == PROFILE["age"]
    assert created.json()["height_cm"] == PROFILE["height_cm"]
    assert "user_id" not in created.json()

    updated_payload = {**PROFILE, "age": 32, "weight_kg": 66, "workouts_per_week": 4}
    updated = client.put("/api/profile", json=updated_payload)
    assert updated.status_code == 200
    assert updated.json()["id"] == created.json()["id"]
    assert updated.json()["age"] == 32
    assert updated.json()["weight_kg"] == 66
    assert updated.json()["workouts_per_week"] == 4
    assert updated.json()["available_equipment"] == ["dumbbell", "bands"]
    assert client.get("/api/profile").json() == updated.json()

    with client.app.state.session_factory() as db:
        recorded_weights = db.scalars(select(WeightHistory).order_by(WeightHistory.recorded_at)).all()
        assert [entry.weight_kg for entry in recorded_weights] == [66]

    unchanged_weight_update = client.put(
        "/api/profile",
        json={**updated_payload, "age": 33},
    )
    assert unchanged_weight_update.status_code == 200

    with client.app.state.session_factory() as db:
        assert len(db.scalars(select(UserProfile)).all()) == 1
        assert len(db.scalars(select(WeightHistory)).all()) == 1


def test_profiles_are_isolated_by_authenticated_user(client):
    assert register(client, "owner@example.com").status_code == 201
    owner_profile = client.put("/api/profile", json=PROFILE)
    assert owner_profile.status_code == 200

    other_client = TestClient(client.app)
    try:
        assert register(other_client, "other@example.com").status_code == 201
        assert other_client.get("/api/profile").json() is None

        attempted_owner_override = other_client.put(
            "/api/profile",
            json={**PROFILE, "weight_kg": 40, "user_id": owner_profile.json()["id"]},
        )
        assert attempted_owner_override.status_code == 422

        own_profile = other_client.put("/api/profile", json={**PROFILE, "weight_kg": 80})
        assert own_profile.status_code == 200
        assert own_profile.json()["weight_kg"] == 80
        assert client.get("/api/profile").json()["weight_kg"] == PROFILE["weight_kg"]
    finally:
        other_client.close()


def test_profile_rejects_missing_and_out_of_range_values(client):
    assert register(client, "validation@example.com").status_code == 201

    missing_value = {key: value for key, value in PROFILE.items() if key != "workouts_per_week"}
    below_range = {**PROFILE, "age": 12}
    invalid_choice = {**PROFILE, "fitness_goal": "unrecognized"}
    non_finite_height = {**PROFILE, "height_cm": float("nan")}
    unknown_equipment = {**PROFILE, "available_equipment": ["spaceship"]}

    assert client.put("/api/profile", json=missing_value).status_code == 422
    assert client.put("/api/profile", json=below_range).status_code == 422
    assert client.put("/api/profile", json=invalid_choice).status_code == 422
    assert client.put("/api/profile", json=unknown_equipment).status_code == 422
    assert client.put(
        "/api/profile",
        content=json.dumps(non_finite_height),
        headers={"Content-Type": "application/json"},
    ).status_code == 422
    assert client.get("/api/profile").json() is None


def test_profile_persists_after_app_restart(tmp_path):
    database_url = f"sqlite:///{(tmp_path / 'profile-persistence.sqlite3').as_posix()}"
    first_app = create_app(database_url, import_exercises=False, import_foods=False)
    with TestClient(first_app) as first_client:
        assert register(first_client, "persistent-profile@example.com").status_code == 201
        assert first_client.put("/api/profile", json=PROFILE).status_code == 200

    second_app = create_app(database_url, import_exercises=False, import_foods=False)
    with TestClient(second_app) as second_client:
        login = second_client.post(
            "/api/auth/login",
            json={"email": "persistent-profile@example.com", "password": "valid-profile-test-password"},
        )
        assert login.status_code == 200
        profile = second_client.get("/api/profile")
        assert profile.status_code == 200
        assert profile.json()["age"] == PROFILE["age"]
        assert profile.json()["weight_kg"] == PROFILE["weight_kg"]


def test_existing_profile_table_gets_equipment_column_without_losing_rows(tmp_path):
    engine = build_engine(f"sqlite:///{(tmp_path / 'old-profile.sqlite3').as_posix()}")
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE user_profiles (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, age INTEGER NOT NULL, "
            "height_cm FLOAT NOT NULL, weight_kg FLOAT NOT NULL, fitness_goal VARCHAR(32) NOT NULL, "
            "experience_level VARCHAR(24) NOT NULL, workouts_per_week INTEGER NOT NULL)"
        )
        connection.exec_driver_sql(
            "INSERT INTO user_profiles VALUES (1, 5, 21, 175, 63, 'general_fitness', 'beginner', 3)"
        )

    ensure_profile_equipment_column(engine)

    with engine.connect() as connection:
        row = connection.exec_driver_sql(
            "SELECT user_id, available_equipment FROM user_profiles WHERE id = 1"
        ).one()
    assert row == (5, "[]")
    engine.dispose()