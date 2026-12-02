# Architecture

## Implemented local-first path

1. The browser loads workspace records from IndexedDB.
2. A workspace create/update/delete is committed to IndexedDB.
3. The interface reflects the local result and reports browser connectivity separately.
4. On reload, the browser reads persisted records and reconstructs the workspace list.
5. Workspace JSON can be exported for backup and imported to another browser profile.

## Current trust and consistency boundary

IndexedDB is local to a browser origin and profile. It is not a shared server database. Browser online status only indicates network connectivity; it is not proof that a remote service is reachable or synchronized. The demo therefore avoids claiming that local writes have reached a server.

## Intended distributed architecture (future)

- Next.js client: presentation and local-first interaction.
- IndexedDB: durable local workspace store and future retryable outbox.
- FastAPI: authenticated synchronization boundary.
- PostgreSQL: authoritative remote workspace and snapshot store.

A remote sync write should include an operation ID and expected base version. The server should deduplicate operation IDs and apply matching-version updates transactionally. When the expected version is stale, return a structured conflict and retain the local operation for user resolution. A second device should restore only snapshots authorized for that account.

## Planned server entities

- `users`: account identity and security metadata.
- `workspaces`: owner, title, timestamps, current version.
- `workspace_snapshots`: immutable versioned JSON state.
- `sync_events`: operation ID, base version, outcome and timestamp.
- `devices`: user-owned device sessions and last-seen metadata.

## Security requirements before remote deployment

Authentication and authorization are not implemented. Before enabling remote workspace APIs, enforce ownership on every operation, use secure HttpOnly cookies or another reviewed session mechanism, configure strict CORS and CSRF protections as appropriate, validate payload sizes, and never store credentials in IndexedDB. Do not expose a database connection string to the browser.
