import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client():
    app = create_app("sqlite://", import_exercises=False, import_foods=False)
    with TestClient(app) as test_client:
        yield test_client