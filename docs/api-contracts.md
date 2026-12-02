# API contracts (planned)

Base path: `/api/v1`

## Implemented

### `GET /health`

Returns `200` when the API process is responding:

```json
{"status":"ok","service":"continuum-api"}
```

This is a liveness check only; it does not claim PostgreSQL is reachable.

## Planned workspace API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/workspaces` | Create workspace |
| GET | `/workspaces` | List current user's workspaces |
| GET | `/workspaces/{id}` | Read workspace and latest version |
| PUT | `/workspaces/{id}/state` | Apply versioned state update |
| GET | `/workspaces/{id}/snapshots` | List recovery points |
| GET | `/workspaces/{id}/snapshots/{version}` | Restore a particular snapshot |
| POST | `/sync/batch` | Submit idempotent queued operations |

A stale update should return `409 Conflict` with a machine-readable error code, current server version, and current state reference. Authentication and ownership checks are required before any workspace data is returned or mutated.
