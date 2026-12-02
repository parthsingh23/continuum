# Submission readiness checklist

## Functional
- [ ] Register, login, logout, and reload session.
- [ ] Create workspace and sync to PostgreSQL.
- [ ] Verify a repeated create does not create duplicates.
- [ ] Edit offline, refresh, reconnect, and sync.
- [ ] Verify active UI panel, workflow stage, selected components, navigation trail, unfinished draft, partial-action progress, and temporary calculation survive refresh and cloud restore.
- [ ] Verify pending outbox survives browser restart.
- [ ] Verify authenticated workspace listing in a second browser profile.
- [ ] Trigger a stale version conflict from two clients.
- [ ] Test both conflict resolution paths.
- [ ] Restore an older snapshot and verify version increments.
- [ ] Verify one account cannot read or mutate another account's workspace.
- [ ] Verify deletion is blocked offline for remote workspaces.

## Engineering
- [ ] Run Alembic migrations on a clean PostgreSQL database.
- [ ] Run backend Ruff and pytest.
- [ ] Run frontend lint, typecheck, and production build.
- [ ] Verify readiness returns 503 when PostgreSQL is unavailable.
- [ ] Configure production secret, HTTPS, and exact CORS origins.
- [ ] Run a security review and test rate limiting before public production use.

## Submission
- [ ] Deploy frontend and backend.
- [ ] Configure production PostgreSQL and backups.
- [ ] Record the demo video.
- [ ] Add deployment and demo URLs to README.
- [ ] Confirm organizer's required branch and submission form.
