# Judging pitch and technical Q&A

## One-line positioning

**Continuum is a local-first state continuity layer that reconstructs both workspace data and the user’s operational context across devices, while preventing stale devices from silently overwriting newer state.**

## 60-second pitch

“Most web apps treat a lost connection as a broken experience. Continuum treats connectivity as an unreliable dependency.

When you edit a workspace, the browser commits both its content and operational state to IndexedDB immediately and records a durable pending operation. That includes the active UI panel, workflow stage, selected components, navigation, unfinished draft, partial-action progress, and temporary calculations. You can continue working offline and reload without losing that context.

When you reconnect, Continuum sends the latest workspace state with an operation ID and the last server version it observed. The API checks ownership, deduplicates retries, and compares versions inside a database transaction. If another device has already changed the workspace, the server returns a conflict instead of silently overwriting it.

You can explicitly accept the server version or reapply your local version. Every accepted server version becomes an immutable recovery point.

The core idea is simple: local responsiveness, reliable retries, and honest conflict handling.”

## What to demonstrate

1. Create a workspace and add a meaningful note and tasks.
2. Go offline and continue editing.
3. Refresh while offline to prove durable local persistence.
4. Reconnect and sync.
5. Restore the same account in a second browser profile.
6. Make conflicting edits from both profiles.
7. Show the 409 response and the two user-controlled resolution paths.
8. Restore an older snapshot and show that it becomes a new version.

## Differentiators worth emphasizing

- **Local-first, not offline-themed UI:** actual browser persistence and an outbox.
- **No silent last-write-wins:** version checks protect concurrent device changes.
- **Retry safety:** stable operation IDs and client-generated workspace IDs handle ambiguous network outcomes.
- **Recoverability:** immutable snapshots make restore auditable.
- **Explicit consistency boundary:** manual sync and conflict choices are visible, not hidden behind a fake “synced” badge.

## Technical questions

### Why not use a CRDT?

The product currently edits a workspace as a complete document and needs safe multi-device continuity, not simultaneous character-level collaboration. Optimistic concurrency is smaller, easier to reason about, and makes conflicts visible. A CRDT becomes justified if true real-time co-editing becomes a requirement.

### Why is synchronization manual?

It makes acknowledgements and conflicts observable during the prototype and avoids background retries hiding important states. Automatic retry with backoff can be added after the conflict workflow and operational telemetry are stable.

### What happens if the server commits but the response is lost?

The client retries with the same workspace UUID or operation ID. The API returns the existing creation or original operation result rather than applying it a second time.

### What happens when two devices edit the same version?

The first transaction advances the version. The second receives HTTP 409 with the current server state. The local outbox remains until the user accepts the remote state or rebases the local state onto the latest version with a new operation ID.

### What is not finished?

There is no CRDT collaboration, offline delete tombstone, password recovery, email verification, rate limiting, or automatic background sync. These are explicit next steps, not claimed features.

## Closing line

“Continuum does not promise that networks never fail. It makes sure that a network failure does not have to become lost work.”
