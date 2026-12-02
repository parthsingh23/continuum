# Judge demo script (6–7 minutes)

## 1. State the problem (30 seconds)

“Continuum protects work from unreliable connectivity. It stores changes locally first, then reconciles with a server using version checks so one device cannot silently overwrite another.”

## 2. Offline-first workflow (75 seconds)\n\n1. Install the PWA from the browser if supported, or confirm the service worker is active in DevTools > Application.

1. Sign in or create an account.
2. Create a workspace with a note and two tasks.\n4. Open the Activity tab, change the workflow stage, select components, and enter an unfinished draft plus a temporary calculation.\n4. Return to the Workspace tab and note the current UI position.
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

1. Open a private/incognito browser window or a second browser profile.
2. Sign in using the same account.
3. Click **Restore from cloud**.
4. Open the restored workspace and show its server version.\n5. Show that its active panel, workflow stage, selected components, navigation trail, unfinished draft, partial-action progress, and temporary calculation were restored.
5. Make a small change on the second profile and sync it.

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
