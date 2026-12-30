# Operations

## Probes

```bash
curl -s http://localhost:3004/health   # {"status":"ok"}
curl -s http://localhost:3004/ready    # {"status":"ok"} when SQLite answers; 503 otherwise
```

Readiness does not depend on the services: a console with every service down is still ready to show you that.

## Environment

Nothing is strictly required to start except the variables named in `services.json`. Full list: [.env.example](../.env.example). Keep `COOKIE_SECURE=true` in production (the cookie is then only sent over HTTPS).

## Deploy

```bash
git pull
npm ci && npm run build     # adapter-node application to build/
pm2 reload console          # zero downtime; the new process signals ready after listen()
```

The process must be reloaded after a build so `server.mjs` starts the new adapter-node handler. There is no wildcard SPA fallback; direct browser URLs are SvelteKit filesystem routes.

## TLS

Either terminate at a reverse proxy (list its address in `TRUSTED_PROXIES`, `127.0.0.1,::1` when it runs on the same host, so lockouts and rate limits use the real client IP) or set `TLS_CERT_PATH` / `TLS_KEY_PATH` to serve HTTPS directly with HSTS.

## Docker

```bash
docker build -t atc-console .
docker run -d --name atc-console -p 3004:3004 -v atc-console-data:/data -v $PWD/services.json:/config/services.json:ro --env-file .env -e DB_PATH=/data/console.db -e SERVICES_FILE=/config/services.json atc-console
docker exec -it atc-console npm run admin -- create ali
```

The explicit path overrides prevent the host-oriented defaults in `.env` from bypassing the
persistent volume and mounted service catalog. The health check follows `PORT`; a custom port must
be set and published consistently, for example `-e PORT=4304 -p 4304:4304`. Named-volume ownership
is initialized for the non-root `node` user; make bind-mounted data directories writable by it.

## Logs

JSON lines. `Authorization` and `Cookie` are redacted. Watch for `login.failed` bursts in the audit table rather than in logs.

## Backups

```bash
sqlite3 data/console.db ".backup 'console-$(date +%F).db'"
```

`GET /api/health` (signed-in) reports the database file, its size, the write-ahead log size, page counts and the last checkpoint; the About page shows it. **Checkpoint** (admin without a service scope, confirmed, recorded as `console.db.checkpoint`) folds the log back in and truncates it. The console does not back up `console.db` itself: the atc-backup `atc-console` source does, through the stack's `DB_FILES` map.

During shutdown, requests that slip past the listener are answered `503 SHUTTING_DOWN` with `Retry-After: 5` and `Connection: close`, never a 500.

The database holds admins (with password hashes and TOTP secrets), sessions and the audit log. Treat backups as secrets.
