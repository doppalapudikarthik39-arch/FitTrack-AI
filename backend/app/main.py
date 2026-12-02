from contextlib import asynccontextmanager
import math
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from fastapi.staticfiles import StaticFiles

from .config import ALLOWED_ORIGINS, DATABASE_URL
from .database import Base, build_engine, create_session_factory, ensure_profile_equipment_column
from .routes.auth import router as auth_router
from .routes.progress import router as progress_router
from .routes.profiles import router as profile_router
from .routes.sessions import router as session_router
from .routes.workouts import router as workout_router
from .services.exercise_catalog import import_missing_exercises
from .routes.nutrition import router as nutrition_router
from .services.food_catalog import import_indian_foods


def _json_safe_validation_value(value):
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {key: _json_safe_validation_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe_validation_value(item) for item in value]
    return value


def create_app(
    database_url: str = DATABASE_URL,
    import_exercises: bool = True,
    import_foods: bool = True,
) -> FastAPI:
    engine = build_engine(database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(bind=engine)
        ensure_profile_equipment_column(engine)
        if import_exercises:
            with app.state.session_factory() as db:
                import_missing_exercises(db)
        if import_foods:
            with app.state.session_factory() as db:
                import_indian_foods(db)
        yield
        engine.dispose()

    app = FastAPI(title="FitTrack AI API", version="0.1.0", lifespan=lifespan)
    app.state.engine = engine
    app.state.session_factory = create_session_factory(engine)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
    app.include_router(auth_router)
    app.include_router(progress_router)
    app.include_router(profile_router)
    app.include_router(workout_router)
    app.include_router(session_router)
    app.include_router(nutrition_router)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(request: Request, error: RequestValidationError):
        details = _json_safe_validation_value(error.errors())
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(details)})

    @app.get("/api/health", tags=["health"])
    def health_check():
        return {"status": "ok"}

    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if frontend_dist.is_dir():
        app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")

    return app


app = create_app()