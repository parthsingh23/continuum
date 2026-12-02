# Demo script (4–5 minutes)

## 1. Introduce the problem (30 seconds)

“Work gets interrupted by dropped connections, browser restarts, and switching contexts. Continuum is a local-first workspace prototype that keeps notes and tasks available in the browser and makes the persistence boundary visible.”

## 2. Create real data (60 seconds)

1. Open the app.
2. Create a workspace named `Hackathon research`.
3. Add two tasks and a short note.
4. Rename the workspace and open it again.

## 3. Prove persistence (45 seconds)

1. Refresh the page.
2. Reopen the workspace.
3. Show that the title, note, and tasks remain because they were stored in IndexedDB.

## 4. Demonstrate offline editing (60 seconds)

1. Use browser developer tools Network > Offline, or disconnect the network.
2. Confirm the UI reports offline mode.
3. Add a task and change the note.
4. Refresh while still offline.
5. Reopen the workspace and show that local edits remain available.

## 5. Demonstrate backup portability (45 seconds)

1. Export the workspace JSON.
2. Import the JSON backup.
3. Explain that this is a portable recovery path for the prototype, not automatic cross-device sync.

## 6. Explain the distributed-systems roadmap honestly (45 seconds)

Describe the intended idempotent outbox, version-based optimistic concurrency, 409 conflict response, and server snapshots. State clearly that remote sync, login, and PostgreSQL workspace persistence are not implemented in this submission.

## Reset

Delete test workspaces in the UI or clear this site's storage from browser developer tools. Export any data needed before resetting.
