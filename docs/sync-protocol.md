# Sync protocol and consistency guarantees

## Why full-state optimistic concurrency?

Continuum stores a complete workspace document. A client submits the last server version it observed. The server accepts the update only if that version is still current. This keeps the protocol understandable and prevents last-write-wins data loss without introducing a CRDT before collaborative editing is required.

## State machine

```mermaid
stateDiagram-v2
    [*] --> LocalOnly
    LocalOnly --> Pending: Local edit committed
    Synced --> Pending: Local edit committed
    Pending --> Syncing: User selects Sync now
    Syncing --> Synced: Server acknowledgement
    Syncing --> Conflict: HTTP 409
    Syncing --> Pending: Network or server failure
    Conflict --> Synced: Accept server state
    Conflict --> Pending: Rebase local state
```

## Successful update

```mermaid
sequenceDiagram
    participant UI as Browser UI
    participant IDB as IndexedDB
    participant API as FastAPI
    participant DB as PostgreSQL

    UI->>IDB: Write workspace + coalesced outbox in one transaction
    IDB-->>UI: Local commit complete
    UI->>API: POST /workspaces/{id}/sync
    Note over UI,API: operation_id + expected_version + full state
    API->>DB: Begin transaction
    API->>DB: Lock owned workspace row
    API->>DB: Check operation idempotency ledger
    API->>DB: Compare expected_version
    API->>DB: Update workspace + insert snapshot + operation record
    API->>DB: Commit
    API-->>UI: Acknowledge new version
    UI->>IDB: Store remote version + remove outbox item
```

## Conflict

```mermaid
sequenceDiagram
    participant A as Device A
    participant B as Device B
    participant API as FastAPI
    participant DB as PostgreSQL

    A->>API: Update expected_version=7
    API->>DB: Commit version 8
    B->>API: Update expected_version=7
    API->>DB: Read current version 8
    API-->>B: 409 VERSION_CONFLICT + current state
    Note over B: Keep local outbox entry
    B->>B: User chooses server or local state
    B->>API: If local chosen, new operation ID + expected_version=8
```

## Invariants

1. Local edits are committed before a network request begins.
2. Workspace data and its pending outbox entry are written in one IndexedDB transaction.
3. A pending operation retains its operation ID across retries.
4. The server applies a given user operation ID at most once.
5. Every workspace query is constrained by the authenticated owner.
6. Every accepted update increments the version exactly once.
7. Every accepted version has an immutable snapshot.
8. A stale update never changes server state.
9. The browser removes a pending operation only after a successful server acknowledgement or an explicit user decision to accept remote state.
10. Snapshot restoration creates a new version; historical snapshots are not rewritten.

## Failure handling

| Failure point | Expected behavior |
|---|---|
| Browser closes before local transaction commits | IndexedDB transaction aborts; no success is shown |
| Browser closes after local commit, before sync | Outbox survives reload and can be retried |
| Server commits but response is lost during first create | Stable client workspace ID makes retry return the existing workspace |
| Server commits update but response is lost | Same operation ID returns the original acknowledged snapshot/version |
| Two devices update from the same base version | First accepted update wins; the second receives 409 |
| PostgreSQL is unavailable | Readiness check fails; pending local work remains |
| User is not authenticated | Workspace endpoints return 401 |
| User requests another account's workspace | API returns 404 without exposing its contents |

## Explicitly out of scope

- CRDTs and simultaneous character-level collaboration.
- Automatic background synchronization.
- Offline deletion tombstones.
- Automatic conflict merging.
- Unlimited production snapshot retention.
