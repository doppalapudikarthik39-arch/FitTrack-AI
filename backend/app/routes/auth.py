import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from ..config import (
    SESSION_COOKIE_NAME,
    SESSION_COOKIE_PATH,
    SESSION_COOKIE_SECURE,
    SESSION_TTL_SECONDS,
    LEGACY_SESSION_COOKIE_PATH,
)
from ..database import get_db
from ..models import AuthSession, User
from ..schemas import LoginInput, RegistrationInput, UserResponse, UserUpdateInput
from ..security import (
    create_session_token,
    hash_password,
    hash_session_token,
    verify_password,
    verify_unknown_user_password,
)


router = APIRouter(prefix="/api/auth", tags=["authentication"])


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        path=SESSION_COOKIE_PATH,
        secure=SESSION_COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )
    _clear_legacy_session_cookie(response)


def _clear_legacy_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path=LEGACY_SESSION_COOKIE_PATH,
        secure=SESSION_COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )


def _clear_session_cookies(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path=SESSION_COOKIE_PATH,
        secure=SESSION_COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )
    _clear_legacy_session_cookie(response)


def _create_session(db: Session, user: User, response: Response) -> None:
    token = create_session_token()
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=int(time.time()) + SESSION_TTL_SECONDS,
        )
    )
    db.commit()
    _set_session_cookie(response, token)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegistrationInput,
    response: Response,
    db: Session = Depends(get_db),
):
    normalized_email = str(payload.email).strip().casefold()
    existing_user = db.scalar(select(User).where(User.email == normalized_email))
    if existing_user:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")

    user = User(
        email=normalized_email,
        display_name=payload.display_name,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.flush()
        _create_session(db, user, response)
        db.refresh(user)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        ) from error
    return user


@router.post("/login", response_model=UserResponse)
def login(
    payload: LoginInput,
    response: Response,
    db: Session = Depends(get_db),
):
    normalized_email = str(payload.email).strip().casefold()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None:
        verify_unknown_user_password(payload.password)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect")
    if not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect")

    _create_session(db, user, response)
    return user


def get_authenticated_user(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    auth_session = db.scalar(
        select(AuthSession)
        .options(joinedload(AuthSession.user))
        .where(AuthSession.token_hash == hash_session_token(token))
    )
    now = int(time.time())
    if auth_session is None or auth_session.revoked_at is not None or auth_session.expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    if not auth_session.user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=max(0, auth_session.expires_at - now),
        path=SESSION_COOKIE_PATH,
        secure=SESSION_COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )
    _clear_legacy_session_cookie(response)
    return auth_session.user


@router.get("/me", response_model=UserResponse)
def current_user(user: User = Depends(get_authenticated_user)):
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        auth_session = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == hash_session_token(token))
        )
        if auth_session is not None and auth_session.revoked_at is None:
            auth_session.revoked_at = int(time.time())
            db.commit()

    logout_response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_session_cookies(logout_response)
    return logout_response


@router.put("/me", response_model=UserResponse)
def update_current_user(
    payload: UserUpdateInput,
    response: Response,
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    del response
    user.display_name = payload.display_name
    db.commit()
    db.refresh(user)
    return user


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_current_user(
    user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
):
    db.delete(user)
    db.commit()