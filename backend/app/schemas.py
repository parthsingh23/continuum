from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    email: EmailStr


class WorkspaceCreate(BaseModel):
    id: UUID | None = None
    title: str = Field(min_length=1, max_length=120)
    state: dict[str, Any] = Field(default_factory=dict)


class SyncRequest(BaseModel):
    operation_id: str = Field(min_length=1, max_length=36)
    expected_version: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=120)
    state: dict[str, Any]


class SnapshotResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    version: int
    title: str
    state: dict[str, Any]
    created_at: datetime


class WorkspaceResponse(BaseModel):
    idempotent_replay: bool = False
    id: str
    title: str
    version: int
    state: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class SyncResponse(WorkspaceResponse):
    idempotent_replay: bool = False
