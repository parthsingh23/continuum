from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import get_current_user
from app.models import SyncOperation, User, Workspace, WorkspaceSnapshot
from app.schemas import (
    SnapshotResponse,
    SyncRequest,
    SyncResponse,
    WorkspaceCreate,
    WorkspaceResponse,
)

router = APIRouter(tags=["workspaces"])


def as_response(workspace: Workspace, replay: bool = False) -> dict:
    return {
        "id": workspace.id,
        "title": workspace.title,
        "version": workspace.version,
        "state": workspace.state,
        "created_at": workspace.created_at,
        "updated_at": workspace.updated_at,
        "idempotent_replay": replay,
    }


def as_snapshot_response(snapshot: WorkspaceSnapshot) -> dict:
    return {
        "id": snapshot.workspace_id,
        "title": snapshot.title,
        "version": snapshot.version,
        "state": snapshot.state,
        "created_at": snapshot.created_at,
        "updated_at": snapshot.created_at,
        "idempotent_replay": True,
    }


def owned_workspace(db: Session, user: User, workspace_id: str, *, lock: bool = False) -> Workspace:
    query = select(Workspace).where(Workspace.id == workspace_id, Workspace.owner_id == user.id)
    if lock:
        query = query.with_for_update()
    workspace = db.scalar(query)
    if not workspace:
        raise HTTPException(status_code=404, detail={"code": "WORKSPACE_NOT_FOUND"})
    return workspace


@router.post("/workspaces", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
def create_workspace(payload: WorkspaceCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail={"code": "EMPTY_TITLE"})
    if payload.id:
        existing = db.get(Workspace, str(payload.id))
        if existing:
            if existing.owner_id != user.id:
                raise HTTPException(status_code=409, detail={"code": "WORKSPACE_ID_ALREADY_CLAIMED"})
            return as_response(existing, replay=True)
    workspace_values = {"owner_id": user.id, "title": title, "state": payload.state, "version": 1}
    if payload.id:
        workspace_values["id"] = str(payload.id)
    workspace = Workspace(**workspace_values)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceSnapshot(workspace_id=workspace.id, version=1, title=workspace.title, state=workspace.state))
    db.commit()
    db.refresh(workspace)
    return as_response(workspace)


@router.get("/workspaces", response_model=list[WorkspaceResponse])
def list_workspaces(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    rows = db.scalars(select(Workspace).where(Workspace.owner_id == user.id).order_by(Workspace.updated_at.desc())).all()
    return [as_response(row) for row in rows]


@router.get("/workspaces/{workspace_id}", response_model=WorkspaceResponse)
def get_workspace(workspace_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return as_response(owned_workspace(db, user, str(workspace_id)))


@router.post("/workspaces/{workspace_id}/sync", response_model=SyncResponse)
def sync_workspace(workspace_id: UUID, payload: SyncRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    try:
        UUID(payload.operation_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "INVALID_OPERATION_ID"}) from exc

    workspace = owned_workspace(db, user, str(workspace_id), lock=True)
    previous = db.scalar(select(SyncOperation).where(
        SyncOperation.user_id == user.id,
        SyncOperation.operation_id == payload.operation_id,
    ))
    if previous:
        if previous.workspace_id != workspace.id:
            raise HTTPException(status_code=409, detail={"code": "IDEMPOTENCY_KEY_REUSED"})
        snapshot_result = db.scalar(select(WorkspaceSnapshot).where(
            WorkspaceSnapshot.workspace_id == workspace.id,
            WorkspaceSnapshot.version == previous.resulting_version,
        ))
        return as_snapshot_response(snapshot_result) if snapshot_result else as_response(workspace, replay=True)

    if workspace.version != payload.expected_version:
        raise HTTPException(status_code=409, detail={
            "code": "VERSION_CONFLICT",
            "expected_version": payload.expected_version,
            "current_version": workspace.version,
            "current_state": {"title": workspace.title, **workspace.state},
        })

    workspace.title = payload.title.strip()
    if not workspace.title:
        raise HTTPException(status_code=422, detail={"code": "EMPTY_TITLE"})
    workspace.state = payload.state
    workspace.version += 1
    db.add(WorkspaceSnapshot(
        workspace_id=workspace.id, version=workspace.version,
        title=workspace.title, state=workspace.state,
    ))
    db.add(SyncOperation(
        user_id=user.id, workspace_id=workspace.id,
        operation_id=payload.operation_id, resulting_version=workspace.version,
    ))
    db.commit()
    db.refresh(workspace)
    return as_response(workspace)


@router.get("/workspaces/{workspace_id}/snapshots", response_model=list[SnapshotResponse])
def list_snapshots(workspace_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[WorkspaceSnapshot]:
    workspace = owned_workspace(db, user, str(workspace_id))
    return list(db.scalars(
        select(WorkspaceSnapshot).where(WorkspaceSnapshot.workspace_id == workspace.id).order_by(WorkspaceSnapshot.version.desc())
    ).all())


@router.post("/workspaces/{workspace_id}/snapshots/{version}/restore", response_model=SyncResponse)
def restore_snapshot(workspace_id: UUID, version: int, payload: SyncRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    try:
        UUID(payload.operation_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "INVALID_OPERATION_ID"}) from exc
    workspace = owned_workspace(db, user, str(workspace_id), lock=True)
    previous = db.scalar(select(SyncOperation).where(
        SyncOperation.user_id == user.id,
        SyncOperation.operation_id == payload.operation_id,
    ))
    if previous:
        if previous.workspace_id != workspace.id:
            raise HTTPException(status_code=409, detail={"code": "IDEMPOTENCY_KEY_REUSED"})
        snapshot_result = db.scalar(select(WorkspaceSnapshot).where(
            WorkspaceSnapshot.workspace_id == workspace.id,
            WorkspaceSnapshot.version == previous.resulting_version,
        ))
        return as_snapshot_response(snapshot_result) if snapshot_result else as_response(workspace, replay=True)
    snapshot = db.scalar(select(WorkspaceSnapshot).where(
        WorkspaceSnapshot.workspace_id == workspace.id,
        WorkspaceSnapshot.version == version,
    ))
    if not snapshot:
        raise HTTPException(status_code=404, detail={"code": "SNAPSHOT_NOT_FOUND"})
    if workspace.version != payload.expected_version:
        raise HTTPException(status_code=409, detail={
            "code": "VERSION_CONFLICT",
            "expected_version": payload.expected_version,
            "current_version": workspace.version,
            "current_state": {"title": workspace.title, **workspace.state},
        })
    workspace.title = snapshot.title
    workspace.state = snapshot.state
    workspace.version += 1
    db.add(WorkspaceSnapshot(
        workspace_id=workspace.id, version=workspace.version,
        title=workspace.title, state=workspace.state,
    ))
    db.add(SyncOperation(
        user_id=user.id, workspace_id=workspace.id,
        operation_id=payload.operation_id, resulting_version=workspace.version,
    ))
    db.commit()
    db.refresh(workspace)
    return as_response(workspace)


@router.delete("/workspaces/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workspace(workspace_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Response:
    workspace = owned_workspace(db, user, str(workspace_id), lock=True)
    db.delete(workspace)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
