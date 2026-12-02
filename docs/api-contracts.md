# API contracts

Base path: `/api/v1`. Authentication uses the `continuum_session` HttpOnly cookie.

## Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create account and session |
| POST | `/auth/login` | Start session |
| POST | `/auth/logout` | Clear session |
| GET | `/auth/me` | Return current user |

Passwords must be 10–128 characters and are stored as Argon2 hashes, never plaintext.

## Workspace APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/workspaces` | Create workspace; optional client UUID makes retries safe |
| GET | `/workspaces` | List workspaces owned by current user |
| GET | `/workspaces/{id}` | Read one owned workspace |
| DELETE | `/workspaces/{id}` | Delete one owned workspace |
| POST | `/workspaces/{id}/sync` | Version-checked, idempotent full-state update |
| GET | `/workspaces/{id}/snapshots` | List immutable snapshots |
| POST | `/workspaces/{id}/snapshots/{version}/restore` | Restore snapshot as a new version |

## Sync request

```json
{
  "operation_id": "8e7df3f8-3f30-4f38-b9f4-8a0f86df5e92",
  "expected_version": 4,
  "title": "Research",
  "state": {
    "note": "Latest notes",
    "tasks": []
  }
}
```

## Conflict response

A stale expected version returns HTTP 409:

```json
{
  "detail": {
    "code": "VERSION_CONFLICT",
    "expected_version": 4,
    "current_version": 5,
    "current_state": {
      "title": "Research",
      "note": "Server copy",
      "tasks": []
    }
  }
}
```

The client must retain its queued operation. It must not automatically retry the same stale payload with a new expected version. A new operation ID is created only after an explicit user choice to reapply the local version.

## Idempotency

The server records accepted operation IDs with a unique `(user_id, operation_id)` constraint. Repeating the same operation ID must not apply another version increment. Reusing an operation ID for a different workspace is rejected.

Workspace creation uses the client-generated workspace UUID as an idempotency key. Repeating creation for the same owner returns the existing workspace; claiming another user's ID is rejected.

## Health

- `GET /health`: process liveness only.
- `GET /health/ready`: database connectivity check; returns 503 when unavailable.
