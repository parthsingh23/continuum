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
    created = client.post("/api/v1/workspaces", json={"title": "Research", "state": {"note": "v1", "tasks": [], "context": {"activePanel": "activity", "workflowStage": "review", "selectedComponents": ["Dataset"], "navigationPath": ["Home", "Activity"], "unsavedDraft": "unfinished", "temporaryCalculation": {"expression": "12 * 4", "result": "48"}, "lastFocusedField": "draft"}}})
    assert created.status_code == 201
    workspace = created.json()
    workspace_id = workspace["id"]

    operation = {
        "operation_id": "8e7df3f8-3f30-4f38-b9f4-8a0f86df5e92",
        "expected_version": 1,
        "title": "Research",
        "state": {"note": "updated", "tasks": [], "context": {"activePanel": "recovery", "workflowStage": "in-progress", "selectedComponents": ["Analysis"], "navigationPath": ["Home", "Recovery"], "unsavedDraft": "next step", "temporaryCalculation": {"expression": "5 + 8", "result": "13"}, "lastFocusedField": "draft"}},
    }
    first = client.post(f"/api/v1/workspaces/{workspace_id}/sync", json=operation)
    assert first.status_code == 200
    assert first.json()["version"] == 2
    assert first.json()["state"]["context"]["activePanel"] == "recovery"
    assert first.json()["state"]["context"]["temporaryCalculation"]["result"] == "13"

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
    denied_sync = client.post(
        f"/api/v1/workspaces/{workspace_id}/sync",
        json={
            "operation_id": "7f9094f7-3e5f-42f0-9e4a-cd1e77a8218c",
            "expected_version": 1,
            "title": "Unauthorized",
            "state": {},
        },
    )
    assert denied_sync.status_code == 404
    denied_delete = client.delete(f"/api/v1/workspaces/{workspace_id}")
    assert denied_delete.status_code == 404
    assert client.get("/api/v1/workspaces").json() == []



def test_snapshot_restore_creates_new_version_and_retry_is_idempotent(client: TestClient) -> None:
    register(client)
    created = client.post("/api/v1/workspaces", json={"title": "Timeline", "state": {"note": "first", "tasks": [], "context": {"activePanel": "activity", "workflowStage": "review", "selectedComponents": ["Report"], "navigationPath": ["Home", "Activity"], "unsavedDraft": "pending thought", "temporaryCalculation": {"expression": "7 * 8", "result": "56"}, "lastFocusedField": "draft"}}})
    workspace_id = created.json()["id"]
    first_update = {
        "operation_id": "18f7d79e-fd11-4d9e-a7c0-8d7f6a1a0e3c",
        "expected_version": 1,
        "title": "Timeline",
        "state": {"note": "second", "tasks": []},
    }
    assert client.post(f"/api/v1/workspaces/{workspace_id}/sync", json=first_update).status_code == 200
    restore = {
        "operation_id": "25e68d3b-f84b-49f7-b0d5-fd55cc79a4df",
        "expected_version": 2,
        "title": "ignored-by-restore",
        "state": {},
    }
    restored = client.post(f"/api/v1/workspaces/{workspace_id}/snapshots/1/restore", json=restore)
    assert restored.status_code == 200
    assert restored.json()["version"] == 3
    assert restored.json()["state"]["note"] == "first"
    assert restored.json()["state"]["context"]["activePanel"] == "activity"
    assert restored.json()["state"]["context"]["temporaryCalculation"]["result"] == "56"

    later_update = {
        "operation_id": "4a54d84b-b4b2-4d52-a0d4-b4d06d33d9f1",
        "expected_version": 3,
        "title": "Timeline",
        "state": {"note": "fourth", "tasks": []},
    }
    assert client.post(f"/api/v1/workspaces/{workspace_id}/sync", json=later_update).json()["version"] == 4

    replay = client.post(f"/api/v1/workspaces/{workspace_id}/snapshots/1/restore", json=restore)
    assert replay.status_code == 200
    assert replay.json()["version"] == 3
    assert replay.json()["state"]["note"] == "first"
    assert replay.json()["state"]["context"]["workflowStage"] == "review"
    assert replay.json()["idempotent_replay"] is True


def test_workspace_creation_with_same_client_id_is_retryable(client: TestClient) -> None:
    from uuid import uuid4

    register(client)
    workspace_id = str(uuid4())
    payload = {"id": workspace_id, "title": "Retry-safe", "state": {"note": "kept"}}
    first = client.post("/api/v1/workspaces", json=payload)
    second = client.post("/api/v1/workspaces", json=payload)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert second.json()["idempotent_replay"] is True
    assert len(client.get("/api/v1/workspaces").json()) == 1
