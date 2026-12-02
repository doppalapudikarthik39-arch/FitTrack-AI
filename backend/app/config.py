import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATA_DIR = BASE_DIR / "data"
DEFAULT_DATABASE_PATH = DEFAULT_DATA_DIR / "fittrack.sqlite3"

DATABASE_URL = os.getenv(
    "FITTRACK_DATABASE_URL",
    f"sqlite:///{DEFAULT_DATABASE_PATH.as_posix()}",
)
SESSION_COOKIE_NAME = "fittrack_session"
SESSION_COOKIE_PATH = "/api"
LEGACY_SESSION_COOKIE_PATH = "/api/auth"
SESSION_COOKIE_SECURE = os.getenv("FITTRACK_SESSION_COOKIE_SECURE", "false").lower() == "true"
SESSION_TTL_SECONDS = max(300, int(os.getenv("FITTRACK_SESSION_TTL_SECONDS", "604800")))
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "FITTRACK_ALLOWED_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173",
    ).split(",")
    if origin.strip()
]