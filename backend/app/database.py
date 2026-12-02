from pathlib import Path

from fastapi import Request
from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


def build_engine(database_url: str):
    parsed_url = make_url(database_url)
    connect_args = {"check_same_thread": False} if parsed_url.drivername.startswith("sqlite") else {}
    engine_options = {"connect_args": connect_args, "pool_pre_ping": True}

    if parsed_url.drivername.startswith("sqlite") and parsed_url.database not in (None, ":memory:"):
        Path(parsed_url.database).parent.mkdir(parents=True, exist_ok=True)
    elif parsed_url.drivername.startswith("sqlite"):
        engine_options["poolclass"] = StaticPool

    return create_engine(database_url, **engine_options)


def create_session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def ensure_profile_equipment_column(engine):
    inspector = inspect(engine)
    if "user_profiles" not in inspector.get_table_names():
        return
    columns = {column["name"] for column in inspector.get_columns("user_profiles")}
    if "available_equipment" in columns:
        return
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "ALTER TABLE user_profiles ADD COLUMN available_equipment JSON NOT NULL DEFAULT '[]'"
        )


def get_db(request: Request):
    session_factory = request.app.state.session_factory
    db: Session = session_factory()
    try:
        yield db
    finally:
        db.close()