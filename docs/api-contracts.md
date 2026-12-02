# API contracts

Base path: `/api/v1`

## Implemented

### `GET /health`

Returns HTTP 200 when the API process responds:

```json
{"status":"ok","service":"continuum-api"}
```

This is a liveness check only. It does not test PostgreSQL or any workspace data service.

## Not implemented in this submission

The following contracts describe the intended remote sync API and must not be treated as live endpoints:

| Method | Endpoint | Intended purpose |
|---|---|---|
| POST | `/workspaces` | Create an authenticated user's workspace |
| GET | `/workspaces` | List that user's workspaces |
| GET | `/workspaces/{id}` | Read workspace metadata and latest version |
| PUT | `/workspaces/{id}/state` | Apply a version-checked state update |
| GET | `/workspaces/{id}/snapshots` | List recovery points |
| GET | `/workspaces/{id}/snapshots/{version}` | Restore a versioned snapshot |
| POST | `/sync/batch` | Process idempotent queued operations |

## Required remote-sync semantics

A future implementation must authenticate and authorize every request, use a transaction for each accepted write, require an idempotency key, and compare an expected version before changing state. Stale writes must return HTTP 409 with a stable error code and the current server version/state. A client must retain pending local operations until it receives a successful acknowledgement.
