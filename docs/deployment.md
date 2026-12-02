# Deployment guide

## Single-server Docker deployment

The Compose stack can run on a Linux VPS or a reachable home server. For a hackathon judge demo, prefer a reliable host with a stable public IP and backups over an intermittently available laptop.

### Prerequisites

- Docker Engine and Docker Compose plugin.
- A domain name with an A record pointing to the server's public IPv4 address (and a correct AAAA record if IPv6 is enabled).
- Inbound TCP ports 80 and 443 open.
- A persistent disk for the PostgreSQL and Caddy volumes.

### Configure secrets

Copy the example:

```bash
cp .env.compose.example .env
```

Edit the root `.env`:

- Set `POSTGRES_PASSWORD` to a long random alphanumeric value.
- Set `SECRET_KEY` to a separate cryptographically random value.
- Set `ENVIRONMENT=production`.
- Set `APP_DOMAIN` to the public domain.
- Set `APP_ORIGIN=https://your-domain`.
- Set `ACME_EMAIL` to an email address for certificate expiry notices.

Never commit `.env`.

### Start the public stack

```bash
docker compose --profile public up --build -d
docker compose ps
docker compose logs -f api web caddy
```

Caddy terminates TLS and reverse-proxies the public domain to Next.js. Next.js proxies `/api/*` to FastAPI on the internal Docker network. PostgreSQL is not published to the host.

### Verify

- Open `https://your-domain`.
- Confirm the PWA manifest and service worker are active.
- Register an account and create a workspace.
- Check `https://your-domain/api/v1/health/ready`.
- Confirm the API docs are available only through the local API port or an explicitly configured protected route.
- Test offline reload after the service worker has installed and cached the app shell.
- Test cross-device restore and a two-device version conflict.

### Operations

- Back up the `continuum-postgres` volume using a PostgreSQL-aware backup process.
- Test restoration of backups before the event.
- Keep Docker images and host packages updated.
- Monitor `docker compose logs` and disk usage.
- Do not expose PostgreSQL or the API's local debug port publicly.
- Keep `ENVIRONMENT=production`; this enables Secure session cookies.

## Local-only stack

For local acceptance testing, keep `ENVIRONMENT=development` and `APP_ORIGIN=http://localhost:3000`, then run:

```bash
docker compose up --build
```

Open `http://localhost:3000`. The public Caddy profile is not started.
