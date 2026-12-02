# Continuum

**WD-01 · StateSync Web** — an offline-first workspace that helps people resume work across browser sessions and devices.

> Hackathon build in progress. This initial milestone provides a typed Next.js client, a FastAPI health API, tests, and the engineering foundation for durable local state and synchronization.

## Product scope

Continuum preserves workspace state (tasks, notes, and resource references), supports local work while offline, and reconciles changes with a server when connectivity returns.

### MVP sequence

1. Workspace CRUD and state snapshots.
2. IndexedDB persistence and offline editing.
3. A retryable sync outbox with idempotent operations.
4. Version checks and explicit conflict responses.
5. Cross-device restore from server snapshots.

**Non-goal for the first milestone:** real-time collaborative editing or CRDT-based merging. The MVP uses optimistic concurrency with explicit conflict handling; it must not silently overwrite stale state.

## Repository layout

- `backend/`: FastAPI application and pytest suite
- `frontend/`: Next.js App Router application
- `docs/`: architecture and API contract
- `.github/`: CI workflow

## Prerequisites

- Python 3.12+
- Node.js 20.9+
- PostgreSQL 16+ (not required for the health endpoint)

## Local development

### Backend (PowerShell)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

API docs: http://127.0.0.1:8000/docs

Run tests with `pytest` from `backend/`.

### Frontend (PowerShell)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment variables

See `backend/.env.example` and `frontend/.env.example`. Never commit real credentials or production secrets.

## Engineering rules

- A feature commit is made only after its relevant checks pass.
- Sync writes must be idempotent and version-aware.
- Offline data is user data: do not silently discard it on errors or conflicts.
- Keep API schemas explicit and validate at the boundary.

## Status

The repository foundation is implemented. The health endpoint and frontend starter are the initial vertical slice; workspace persistence and synchronization are subsequent milestones.
