# Judge demo script (6–7 minutes)

## 1. State the problem (30 seconds)

“Continuum protects work from unreliable connectivity. It stores changes locally first, then reconciles with a server using version checks so one device cannot silently overwrite another.”

## 2. Offline-first workflow (60 seconds)

1. Sign in or create an account.
2. Create a workspace with a note and two tasks.
3. Use DevTools Network > Offline.
4. Edit the note and tasks.
5. Refresh while offline.
6. Show that the local workspace remains and the pending counter is non-zero.

## 3. Synchronize (45 seconds)

1. Restore network connectivity.
2. Click Sync now.
3. Show the pending count drop and the server version appear beside the workspace.
4. Open the API docs or snapshots panel to show server acknowledgement and recovery points.

## 4. Cross-device continuity (60 seconds)

The frontend currently lacks automatic remote-to-local hydration in a fresh browser profile. Use the authenticated API's `GET /workspaces` endpoint to demonstrate that the account's remote workspace is available to the second device. Do not claim that the second browser UI automatically imports it yet.

## 5. Demonstrate conflict handling (90 seconds)

1. Use two browser profiles with the same workspace.
2. Make a change in profile A and sync.
3. Make a different change in profile B using its older base version.
4. Sync profile B.
5. Show the 409 conflict and pending local state.
6. Demonstrate “Use server version” and “Keep my changes and reapply”.

## 6. Demonstrate recovery (45 seconds)

1. Open server recovery points.
2. Restore an older snapshot.
3. Show that the restored content is recorded as a new version, not by rewriting history.

## 7. Close with engineering choices (45 seconds)

Explain the IndexedDB outbox, stable operation IDs, PostgreSQL transaction, row locking, optimistic concurrency, and explicit conflict resolution. State the limitations: manual sync, no CRDT collaboration, no offline remote-delete tombstones, and no password recovery/rate limiting.
