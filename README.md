# Continuum

**WD-01 · StateSync Web**

Continuum is an offline-first workspace built around one promise: your work remains usable when connectivity disappears, and reconnecting should reconcile changes without silently overwriting another device.

## What works

- Create and edit workspaces, notes, and tasks in the browser.
- Install as a Progressive Web App with a cached offline application shell.
- Persist local state in IndexedDB.
- Queue the latest full workspace state in a durable IndexedDB outbox.
- Register and sign in using an API-managed HttpOnly session cookie.
- Synchronize local workspaces to a PostgreSQL-backed FastAPI service.
- Use client-generated workspace IDs so retrying initial creation is safe.
- Apply updates with optimistic version checks and idempotency keys.
- Receive explicit HTTP 409 version conflicts and choose whether to accept the server state or reapply local changes.
- Preserve operational state: active UI panel, workflow stage, selected components, navigation trail, unfinished draft, partial-action progress, last focused field, and temporary calculations.
- Keep immutable server snapshots and restore an older snapshot as a new version.
- Export and import JSON backups.

## Architecture

- **Next.js / TypeScript:** workspace UI and sync orchestration.
- **IndexedDB:** durable local workspace records and a coalescing outbox.
- **FastAPI:** authentication, ownership checks, versioned sync, and snapshot endpoints.
- **SQLAlchemy 2 + PostgreSQL:** authoritative remote state and operation ledger.
- **Alembic:** versioned database migrations.

Detailed design: [sync protocol and failure model](docs/sync-protocol.md) · [security model](docs/security-model.md) · [deployment guide](docs/deployment.md). Judge preparation: [pitch and technical Q&A](docs/judging-pitch.md).

The browser writes locally first. A remote acknowledgement is recorded only after the API confirms the operation. A version conflict leaves the outbox entry in place until the user chooses a resolution.

## Run locally (Windows PowerShell)

### 1. PostgreSQL

Create a database and user in PostgreSQL. For example, from psql as an administrator:

```sql
CREATE USER continuum WITH PASSWORD 'replace-this-password';
CREATE DATABASE continuum OWNER continuum;
```

Do not use that example password in a deployed environment.

### 2. Backend

```powershell
cd backend
Copy-Item .env.example .env
```

Edit `.env` and set `DATABASE_URL` to your PostgreSQL credentials and `SECRET_KEY` to a long random value. Then:

```powershell
uv sync --extra dev
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs  
Liveness: http://localhost:8000/api/v1/health  
Database readiness: http://localhost:8000/api/v1/health/ready

### 3. Frontend

In another terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. The API URL is configured by `NEXT_PUBLIC_API_URL`.

The service worker is registered in production mode. To test offline reload and PWA installation, use Docker Compose or run `npm run build` followed by `npm run start`; the development server intentionally does not register the service worker.

### 4. Run checks

Backend:

```powershell
cd backend
uv run ruff check app tests migrations
uv run pytest
```

Frontend:

```powershell
cd frontend
npm run lint
npm run typecheck
npm run build
```

## Run the full stack with Docker Compose

This is the quickest way to start PostgreSQL, run the Alembic migration, start FastAPI, and serve the Next.js frontend through a same-origin API proxy.

```powershell
Copy-Item .env.compose.example .env
```

Edit the root `.env`. Use a long alphanumeric database password and a separate random signing secret. Then:

```powershell
docker compose up --build
```

Open http://localhost:3000. The API is also bound to localhost:8000 for local inspection. PostgreSQL data is stored in the named `continuum-postgres` volume.

For a public deployment, point your domain DNS to the server, set `ENVIRONMENT=production`, `APP_DOMAIN`, `ACME_EMAIL`, and `APP_ORIGIN=https://your-domain` in the root `.env`, then run `docker compose --profile public up --build -d`. Caddy obtains and renews HTTPS certificates automatically. Replace both secrets and configure persistent database backups. PostgreSQL remains private; the API and web containers bind their debug ports to localhost only.

## Sync protocol

A new workspace uses its client-generated UUID as the server ID. This makes workspace creation retryable if the server commits but the browser loses the response.

Subsequent updates send:
- `operation_id`: unique UUID used as the idempotency key.
- `expected_version`: last server version acknowledged by this client.
- `title` and `state`: complete workspace state.

The API locks the workspace row, checks ownership, checks the idempotency ledger, and compares the expected version before committing. A stale update returns `409 VERSION_CONFLICT` with the current server version and state. The browser retains the queued local state and presents explicit resolution choices.

## Current limitations

- The frontend uses an explicit **Sync now** action; it does not yet silently sync in the background.
- Deleting a previously synchronized workspace requires an active connection. Offline delete tombstones are not implemented.
- Session cookies use HttpOnly and SameSite=Lax, and unsafe requests with a browser Origin are checked against the CORS allowlist. Production still requires HTTPS, a strong secret, and deployment-level security review.
- There is no password reset, email verification, rate limiting, device management, or account recovery.
- PostgreSQL is required for real remote sync. The backend tests use isolated SQLite in-memory databases.
- Snapshot restore is explicit and creates a new version; it does not rewrite snapshot history.

## Demo

Follow [the demo script](docs/demo-script.md). Demonstrate offline editing, then sync from a second browser profile using the same account to prove cross-device restore. Finish by showing a version conflict and the two resolution paths.
