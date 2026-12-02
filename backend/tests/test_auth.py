from sqlalchemy import select

from app.models import AuthSession, User
from app.security import verify_password


def test_registration_creates_hashed_user_and_authenticated_session(client):
    response = client.post(
        "/api/auth/register",
        json={
            "email": "Person@Example.com",
            "display_name": "  Taylor Example  ",
            "password": "correct-horse-battery",
        },
    )

    assert response.status_code == 201
    assert response.json()["email"] == "person@example.com"
    assert response.json()["display_name"] == "Taylor Example"
    assert "httponly" in response.headers["set-cookie"].lower()
    assert "path=/api;" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json()["id"] == response.json()["id"]

    with client.app.state.session_factory() as db:
        user = db.scalar(select(User).where(User.email == "person@example.com"))
        sessions = db.scalars(select(AuthSession).where(AuthSession.user_id == user.id)).all()
        assert user.password_hash != "correct-horse-battery"
        assert verify_password("correct-horse-battery", user.password_hash)
        assert len(sessions) == 1
        assert len(sessions[0].token_hash) == 64


def test_login_accepts_registered_credentials_case_insensitively(client):
    client.post(
        "/api/auth/register",
        json={
            "email": "person@example.com",
            "display_name": "Taylor",
            "password": "correct-horse-battery",
        },
    )
    client.post("/api/auth/logout")

    response = client.post(
        "/api/auth/login",
        json={"email": "PERSON@example.com", "password": "correct-horse-battery"},
    )

    assert response.status_code == 200
    assert response.json()["email"] == "person@example.com"
    assert client.get("/api/auth/me").status_code == 200


def test_invalid_login_uses_generic_error_and_sets_no_session(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "missing@example.com", "password": "incorrect-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Email or password is incorrect"
    assert "set-cookie" not in response.headers
    assert client.get("/api/auth/me").status_code == 401


def test_wrong_password_for_existing_account_is_rejected(client):
    client.post(
        "/api/auth/register",
        json={
            "email": "person@example.com",
            "display_name": "Taylor",
            "password": "correct-horse-battery",
        },
    )
    client.post("/api/auth/logout")

    response = client.post(
        "/api/auth/login",
        json={"email": "person@example.com", "password": "not-the-right-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Email or password is incorrect"
    assert "set-cookie" not in response.headers


def test_logout_revokes_database_session_and_clears_cookie(client):
    client.post(
        "/api/auth/register",
        json={
            "email": "person@example.com",
            "display_name": "Taylor",
            "password": "correct-horse-battery",
        },
    )

    response = client.post("/api/auth/logout")

    assert response.status_code == 204
    assert "max-age=0" in response.headers["set-cookie"].lower()
    assert "path=/api/auth;" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").status_code == 401
    with client.app.state.session_factory() as db:
        session = db.scalar(select(AuthSession))
        assert session.revoked_at is not None


def test_duplicate_registration_is_rejected_without_overwriting_user(client):
    payload = {
        "email": "person@example.com",
        "display_name": "Taylor",
        "password": "correct-horse-battery",
    }
    assert client.post("/api/auth/register", json=payload).status_code == 201
    response = client.post("/api/auth/register", json={**payload, "email": "PERSON@example.com"})

    assert response.status_code == 409
    with client.app.state.session_factory() as db:
        assert len(db.scalars(select(User)).all()) == 1


def test_registration_validates_email_name_and_password(client):
    response = client.post(
        "/api/auth/register",
        json={"email": "not-an-email", "display_name": " ", "password": "short"},
    )

    assert response.status_code == 422
    assert client.get("/api/auth/me").status_code == 401


def test_authenticated_user_can_update_name_and_refresh_session(client):
    registration = client.post(
        "/api/auth/register",
        json={
            "email": "name-update@example.com",
            "display_name": "Before Name",
            "password": "correct-horse-battery",
        },
    )
    assert registration.status_code == 201

    updated = client.put("/api/auth/me", json={"display_name": "  After Name  "})
    assert updated.status_code == 200
    assert updated.json()["display_name"] == "After Name"
    assert client.get("/api/auth/me").json()["display_name"] == "After Name"


def test_name_update_requires_authentication_and_valid_name(client):
    assert client.put("/api/auth/me", json={"display_name": "New Name"}).status_code == 401

    client.post(
        "/api/auth/register",
        json={
            "email": "name-validation@example.com",
            "display_name": "Valid Name",
            "password": "correct-horse-battery",
        },
    )
    assert client.put("/api/auth/me", json={"display_name": "   "}).status_code == 422