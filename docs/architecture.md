# Architecture

## Current foundation

- Next.js App Router is the presentation layer.
- FastAPI exposes the versioned HTTP API under `/api/v1`.
- PostgreSQL is the planned authoritative server store.
- IndexedDB will be the browser's durable local store.

## Target synchronization flow

1. A UI mutation is validated and written to IndexedDB immediately.
2. The client appends an operation to a durable outbox with a globally unique operation ID.
3. When online, the sync worker submits queued operations in order with the operation ID as an idempotency key.
4. The API validates ownership and compares the supplied base version with the current server version.
5. If versions match, the API applies the change transactionally, increments the version, records the event, and returns canonical state.
6. If versions differ, the API returns a structured conflict. The client retains the local change and offers a resolution path; it never silently drops pending local work.
7. A second device restores the latest authorized server snapshot and can participate in the same versioned flow.

## Planned core entities

- `users`: account identity and security metadata.
- `workspaces`: owner, title, timestamps and current version.
- `workspace_snapshots`: immutable versioned state documents.
- `sync_events`: idempotency key, operation type, base version, outcome and timestamps.
- `devices`: user-owned device sessions and last-seen metadata.

## Consistency rules

- Every mutation has an idempotency key.
- Every workspace mutation includes an expected/base version.
- Server writes use a database transaction and optimistic concurrency control.
- A conflict returns current server state/version and does not overwrite it.
- The client does not clear an outbox item until the server acknowledges it.

## Security considerations

Authentication and authorization must be enforced on every workspace endpoint. Cookies must be `HttpOnly`, `Secure` in production and use an appropriate `SameSite` policy. CORS must be restricted to known origins. Do not store credentials in IndexedDB or commit secrets.
