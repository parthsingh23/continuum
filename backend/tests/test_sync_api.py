from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import get_db
from app.main import app
from app.models import Base

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    Base.metadata.create_all(engine)

    def override_get_db() -> Generator[Session, None, None]:
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


def register(client: TestClient, email: str = "one@example.com") -> None:
    response = client.post("/api/v1/auth/register", json={"email": email, "password": "correct-horse-1"})
    assert response.status_code == 201


def test_workspace_sync_is_versioned_and_idempotent(client: TestClient) -> None:
    register(client)
    created = client.post("/api/v1/workspaces", json={"title": "Research", "state": {"note": "v1", "tasks": []}})
    assert created.status_code == 201
    workspace = created.json()
    workspace_id = workspace["id"]

    operation = {
        "operation_id": "8e7df3f8-3f30-4f38-b9f4-8a0f86df5e92",
        "expected_version": 1,
        "title": "Research",
        "state": {"note": "updated", "tasks": []},
    }
    first = client.post(f"/api/v1/workspaces/{workspace_id}/sync", json=operation)
    assert first.status_code == 200
    assert first.json()["version"] == 2

    replay = client.post(f"/api/v1/workspaces/{workspace_id}/sync", json=operation)
    assert replay.status_code == 200
    assert replay.json()["idempotent_replay"] is True

    conflict = client.post(
        f"/api/v1/workspaces/{workspace_id}/sync",
        json={**operation, "operation_id": "f6bb4c62-cf2b-41f7-9eaa-78c42e88d022"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["code"] == "VERSION_CONFLICT"


def test_workspace_data_is_private_to_owner(client: TestClient) -> None:
    register(client)
    created = client.post("/api/v1/workspaces", json={"title": "Private", "state": {}})
    workspace_id = created.json()["id"]
    client.post("/api/v1/auth/logout")
    register(client, "two@example.com")
    response = client.get(f"/api/v1/workspaces/{workspace_id}")
    assert response.status_code == 404
