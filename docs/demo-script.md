# Judge demo script (6–7 minutes)

## 1. State the problem (30 seconds)

“Continuum protects work from unreliable connectivity. It stores changes locally first, then reconstructs the user's operational state and reconciles with a server using version checks so one device cannot silently overwrite another.”

## 2. Offline-first workflow (90 seconds)

1. Install the PWA from the browser if supported, or confirm the service worker is active in DevTools > Application.
2. Sign in or create an account.
3. Create a workspace with a note and two tasks.
4. Open the Activity tab, change the workflow stage, select components, enter an unfinished draft, record a temporary calculation, and set a partial-action label and step count.
5. Leave the workspace on the Activity tab so the active UI position is part of the captured state.
6. Use DevTools Network > Offline.
7. Edit the note, tasks, and operational state.
8. Refresh while offline.
9. Show that the content, Activity tab, workflow stage, selected components, unfinished draft, partial-action progress, and calculation remain. The pending counter should be non-zero.

## 3. Synchronize (45 seconds)

1. Restore network connectivity.
2. Click Sync now.
3. Show the pending count drop and the server version appear beside the workspace.
4. Open the Recovery tab and show immutable server recovery points.

## 4. Cross-device continuity (60 seconds)

1. Open a private/incognito browser window or a second browser profile.
2. Sign in using the same account.
3. Click **Restore from cloud**.
4. Open the restored workspace and show its server version.
5. Show that its active panel, workflow stage, selected components, navigation trail, unfinished draft, partial-action progress, and temporary calculation were restored.
6. Make a small change on the second profile and sync it.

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
3. Show that the restored content and operational context are recorded as a new version, not by rewriting history.

## 7. Close with engineering choices (45 seconds)

Explain the IndexedDB outbox, stable operation IDs, PostgreSQL transaction, row locking, optimistic concurrency, explicit conflict resolution, and the service worker's offline shell. State the limitations: manual sync, no CRDT collaboration, no offline remote-delete tombstones, and no password recovery/rate limiting.

## Important

Do not claim real-time collaboration or automatic background synchronization. The demo's differentiator is safe reconstruction and conflict-aware continuity.
