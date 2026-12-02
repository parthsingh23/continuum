# Security model

## Assets

- Account identity and password hashes.
- Private workspace titles, notes, and task state.
- Session cookies.
- Database credentials and signing secrets.
- Workspace snapshots and synchronization operation history.

## Implemented controls

- Argon2 password hashing via pwdlib.
- Signed expiring session tokens in HttpOnly cookies.
- SameSite=Lax cookie policy; Secure is enabled in production mode.
- Exact-origin CORS allowlist with credentials.
- Mutation requests carrying an Origin header are rejected unless the origin is allowlisted.
- Production mode rejects the development signing secret.
- Owner-scoped workspace reads, writes, snapshot queries, and deletes.
- Database credentials remain on the server.
- No session token is written to IndexedDB or localStorage.\n- The service worker caches only the application shell and static assets; authenticated API responses are excluded.
- Workspace state is validated as JSON objects by Pydantic.

## Risks and mitigations required before public launch

| Risk | Current status | Required action |
|---|---|---|
| Password brute force | Not rate limited | Add per-IP and per-account throttling |
| Account takeover | No email verification or reset flow | Add verified recovery process |
| Secret leakage | Secret is environment-configured | Use secret manager and rotate on exposure |
| Transport interception | Depends on deployment | Enforce HTTPS end-to-end |
| Database loss | No automated backup policy in repo | Configure scheduled backups and restore drills |
| Oversized payloads | Field limits exist for some values; no global body cap | Add request body and nested collection limits |
| Session revocation | Stateless JWT logout clears browser cookie only | Add server-side session/token version or revocation store |
| CSRF | SameSite=Lax and Origin allowlist checks | Add explicit CSRF token if cross-site deployment is required |
| XSS | React escapes text by default | Keep unsafe HTML rendering out; add CSP and dependency review |
| Snapshot growth | Retention is unlimited | Add retention and archival policy |

## Deployment boundary

Serve the frontend and API through one public origin using the Next.js rewrite proxy. Keep PostgreSQL private. Terminate TLS at a trusted reverse proxy. Set `ENVIRONMENT=production`, a long random `SECRET_KEY`, and the exact public frontend origin in `APP_ORIGIN` / `CORS_ORIGINS`.

This is a hackathon prototype and has not undergone an independent security audit.
