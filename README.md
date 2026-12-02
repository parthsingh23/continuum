# Continuum

**WD-01 · StateSync Web**

Continuum is an offline-first workspace prototype for keeping notes and tasks accessible when the network is unreliable. The browser is the immediate source of truth for the local demo; a future authenticated sync service can reconcile it with server snapshots.

## What this submission demonstrates

- Create, rename, and delete workspaces.
- Edit workspace notes and task lists.
- Persist changes in IndexedDB across reloads.
- Continue editing while offline; the browser's online state is shown in the UI.
- Export and import a workspace JSON backup.
- Keep local data visible and intact when the network is unavailable.

## Important scope boundary

This repository demonstrates **local-first persistence**, not production cross-device synchronization. The FastAPI service exposes a health endpoint only. There is no account system, authoritative PostgreSQL workspace store, remote sync API, or multi-device restore yet. The UI must not be interpreted as confirming remote sync. These limitations are documented rather than hidden.

## Architecture

- `frontend/`: Next.js App Router, TypeScript, Tailwind CSS, IndexedDB via the browser platform.
- `backend/`: FastAPI health API.
- `docs/`: architecture, API contract, demo script, and submission checklist.
- `.github/workflows/ci.yml`: backend and frontend checks using committed lockfiles.

## Run locally (Windows PowerShell)

### Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000.

### Backend (optional for the local-first demo)

In a second terminal:

```powershell
cd backend
uv sync --locked --extra dev
Copy-Item .env.example .env
uv run uvicorn app.main:app --reload
```

API docs: http://127.0.0.1:8000/docs  
Health: http://127.0.0.1:8000/api/v1/health

## Run checks

Backend:

```powershell
cd backend
uv sync --locked --extra dev
uv run ruff check app tests
uv run pytest
```

Frontend:

```powershell
cd frontend
npm ci
npm run lint
npm run typecheck
npm run build
```

## Demo

Follow [the submission demo script](docs/demo-script.md). It includes online/offline editing and reload persistence, plus an explicit limitation statement.

## Data and privacy

Workspace content is stored in this browser's IndexedDB. Clearing site data or using a different browser/profile can remove or make that data unavailable. Export regular JSON backups. Do not put passwords, API keys, or other secrets in workspace content. No user account or remote storage is currently provided.

## Project status

This is a hackathon prototype demonstrating local-first workspace continuity. It is not a production-ready multi-device sync service.
