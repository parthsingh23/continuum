# Architecture

## Design goal

Continuum is local-first. The browser should accept edits without waiting for the network, preserve them across reloads, reconstruct the user’s operational context, and synchronize only after the server can safely acknowledge them. A workspace state includes content plus UI position, workflow stage, selected components, navigation trail, unfinished draft, partial-action progress, temporary calculations, and focus context. Permissions are never trusted from a saved client snapshot: the API rechecks authenticated ownership on every operation.

## Data flow

1. The UI updates the workspace in IndexedDB.
2. The same IndexedDB transaction writes or coalesces a pending outbox record keyed by local workspace ID.
3. The outbox retains an operation UUID and the last acknowledged remote version.
4. On explicit sync, the client creates a remote workspace using the stable client UUID, or sends a versioned update.
5. The API authenticates the session, checks workspace ownership, serializes writes with a row lock, and checks the idempotency ledger.
6. A successful update creates an immutable snapshot, increments the version, and records the operation ID in one database transaction.
7. Only after acknowledgement does the browser update its remote version and remove the outbox entry.
8. A stale version returns 409. The client keeps the local draft and lets the user accept server state or rebase the local state onto the current server version.

## Consistency model

This is optimistic concurrency control, not real-time collaborative editing. A full-state write is accepted only when `expected_version == workspace.version`. Concurrent edits from two devices cannot silently overwrite each other. The server serializes updates to the same workspace and preserves each accepted version as a snapshot.

The outbox coalesces repeated local edits into the latest full state for a workspace. It is not an append-only event log. The operation ID remains stable across retries of the same queued operation and is replaced when the user explicitly rebases after a conflict.

## Persistence

### Browser
- `workspaces`: local workspace documents and remote acknowledgement metadata.
- `outbox`: one pending full-state operation per workspace.

### PostgreSQL
- `users`: account credentials and identity.
- `workspaces`: owner, title, current version, and current JSON state.
- `workspace_snapshots`: immutable state at every accepted version.
- `sync_operations`: unique per-user operation IDs and resulting versions.

## Security boundaries

Every workspace query is scoped by authenticated owner ID. Passwords are hashed using Argon2 through pwdlib. Session tokens are signed and stored in HttpOnly cookies. CORS uses an explicit allowlist, browser mutation requests with an Origin header are checked against that allowlist, and production mode rejects the development signing secret.

Before public deployment, configure HTTPS, a strong secret, strict trusted origins, database backups, request-size limits, login/register rate limits, password reset and email verification, and monitoring. This prototype is not a substitute for a security review.

## Known trade-offs

- The UI uses manual synchronization to make acknowledgement and conflict states observable.
- Offline deletion of a remote workspace is blocked rather than silently leaving a server copy behind.
- There is no CRDT or field-level merge. Conflicts require an explicit user decision.
- Snapshot retention is currently unlimited and needs a retention policy for production scale.
