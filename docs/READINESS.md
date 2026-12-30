# console readiness contract

## Purpose

The administrative control plane: one SSR-enabled SvelteKit application running on adapter-node.
It authenticates admins directly (its own accounts, sessions and TOTP — not delegated to `atc-auth`,
which is for end users) and exposes explicit, typed, role-checked filesystem endpoints for every
operation sent through per-service client classes.

## Dependencies

Every service listed in `services.json`, each optional at the level of "console still runs and
serves the UI without it" but required for that service's own pages to work: a call to an
unreachable service answers `502 UPSTREAM_UNREACHABLE` from the console's own API, the UI shows
that service as unreachable rather than the console failing. An answer that breaks off or stalls counts
as unreachable, one above 64 MiB is `502 UPSTREAM_TOO_LARGE`; files are relayed as streams. The audit service is additionally
used (when present, with a write-capable key) as the destination for the console's own log
(`src/lib/server/runtime.js`: `AuditClient` forwarder reading `registry.ofType('atc-audit')[0]`).

## Persistence

SQLite (`DB_PATH`, default `./data/console.db`): `admins` (`totp_secret` always sealed at rest —
see "TOTP secret storage" in README.md), `sessions`, `totp_used` (replay guard), `audit` (the
console's own append-only log of admin actions). Same migration mechanism as every other service
(`src/db.js`: `PRAGMA user_version`, one transaction per migration, WAL). Resealing after a
`SECRETS_KEY` rotation runs at application startup rather than as a numbered migration — it needs
the keys to decrypt with, which the SQL migration runner has no way to supply
(`AdminStore.reseal`, idempotent, all or nothing, see README.md). Also writes `services.json` in place when an admin
changes a service's polling settings through the UI (atomic: temp file + rename,
`ServiceRegistry.save`).

## Health endpoint

`GET /health`: always `{"status":"ok"}`, no dependency checks.

## Readiness endpoint

`GET /ready`: `db.ping()` only — does **not** check any of the services it proxies to. `503` only
on a database problem. No caching (the check itself is cheap).

## Graceful shutdown

SIGTERM/SIGINT → mark the runtime stopping and stop maintenance → stop accepting native HTTP/HTTPS
connections and drain active responses (including uploads) → finish runtime shutdown, flush the
audit-log forwarder and close SQLite → exit. `server.mjs` enforces a 30 s force-exit budget; PM2
`kill_timeout` is 35 000 ms.
`unhandledRejection` runs the same shutdown; `uncaughtException` exits immediately.

## Resource limits

Request body cap 64 KiB for ordinary API calls (2 MiB for content import and render preview, which carry documents) (SvelteKit/adapter-node body handling); file uploads
use the explicit 512 MiB `UploadStream` boundary and stream to `atc-media` with backpressure.
`max_memory_restart`: 300M.

## Timeouts

`SERVICE_TIMEOUT_MS` (default 10 000): every outbound call to a proxied service
(`src/services/client.js`, `AbortSignal.timeout`). A service's own `/health`/`/ready` probe (used
for the overview page) uses a shorter 3 s timeout, independent of `SERVICE_TIMEOUT_MS`.

## Retry policy

None. A failed outbound call to a service is surfaced to the admin as an error; the UI's manual
refresh is the retry mechanism, by design (see the platform-wide "no background polling" rule).

## Idempotency

Session login is rate-limited per IP, not idempotency-guarded (a locked-out account behaves the
same on repeat attempts). Every write the console performs against another service is exactly one
HTTP call with no client-side retry, so idempotency for that operation is whatever guarantee the
target service's endpoint itself makes — the console adds none of its own.

## Backup

The console's own database (admins, sessions, its log) and `services.json` (which service
connections it knows about) need to survive a disk loss; neither is derivable from anything else.

## Restore

Restore the database file and `services.json` together (a stale `services.json` after a database
restore just means the connection list is momentarily out of date, not unsafe) and restart.

## Metrics

None of its own — there is no `src/routes/metrics/+server.ts` endpoint.
The console instead *reads* other services' `/metrics` (via `PrometheusText.parse` in
`src/services/client.js`) to render their dashboards.

## Logging

`ConsoleLogger` from service-core is owned by the process runtime; sensitive authorization/cookie
values never enter application logs, and errors pass `LogFields` (no URL paths or query strings, addresses,
tokens or parser input). An unexpected error of a page goes through the `handleError` hook
(`src/lib/server/request-error-log.js`) to the same logger with the route pattern, instead of
SvelteKit's raw report on stderr. Trace/request context is established by SvelteKit hooks (see
Tracing below). See [OBSERVABILITY.md](../../atc-stack/docs/OBSERVABILITY.md) for the shared vocabulary.

## Tracing

Forwards its own request id (`X-Request-Id`) on every outbound call to a service, via
`RequestContext#propagationHeaders()` (`@atc-web/atc-service-core/request-context`, wired in
`src/services/client.js`) — no route handler or client method has to thread it through explicitly.
The console's own inbound id is always self-generated (`requestIdHeader: false`) — unlike the
gateway, there is no upstream proxy whose header would make sense to trust here, so there is no
`TRUSTED_PROXIES`-style gate on it.

`traceparent` handling uses the shared `@atc-web/atc-service-core/trace` and `/request-context`
primitives every backend service uses, wired by `src/hooks.server.ts` — the same behavior and trust
policy without a framework-specific route plugin. Console's `trustedProxies` (default
empty, since a browser reaches console directly with no proxy in front of it) gates whether an
inbound `traceparent` is ever adopted: untrusted or absent, console mints a fresh W3C trace for
every inbound request; trusted and well-formed, the caller's trace-id is continued instead. A fresh
span id is minted per *outbound hop* (`TraceContext#span()`, via `propagationHeaders()`), not once
and reused for every downstream call — one console request commonly fans out to several services,
and each of those is genuinely a separate hop under the same trace. The trace-id is echoed back to
the browser on the response (`traceparent` response header) so it correlates with what was forwarded
to whichever service(s) the request called. Regression-tested in `test/trace-context.test.js`:
forwarding, per-request trace-id isolation (including under real concurrency), per-hop span
freshness, trusted-inbound-adoption from one of the `TRUSTED_PROXIES`, and a malformed or spoofed inbound
`traceparent` never crashing the request or leaking through to a downstream call. A real,
separate-process console → audit E2E (`atc-stack/test/integration/console-audit-trace.test.js`) proves
the same trace-id crosses into a real downstream service with a fresh span-id there.

## Security model

The client address (rate limits, lockout log, sessions) is the socket address, or, when that
is one of the `TRUSTED_PROXIES`, the first unlisted entry of `X-Forwarded-For` from the right
(`ProxyChain`). Requests to flags, content, export and render name the signed-in admin with an
`ActorToken` under that service's own signing key, bound to the service and to the console role; the
registry refuses a signing key shared by two services or equal to an API key. The lockout counts wrong
passwords and codes on the account and ends every half-finished sign-in. An account's service scope
filters every listing (`AuthRequest.visible`) and every `sid` route (`AuthRequest.assertService`).

Cookie session (`HttpOnly`, `SameSite=Strict`, `Secure` when `COOKIE_SECURE`), CSRF via a required
`X-Console-Request` header on every mutating call, TOTP (RFC 6238, ±1 step, replay-guarded via
`totp_used`; secret sealed at rest under `SECRETS_KEY`, current/previous rotation via `TotpKeyring` —
README.md's "TOTP secret storage" / "Rotating SECRETS_KEY"). Two roles only,
`admin`/`viewer`: viewers read, admins mutate (`requireSession` vs `requireAdmin` per route) — no
finer-grained, per-service permission model. Dummy-hash login timing defence for unknown usernames, same
scrypt cost as real accounts (mirrors the fix made to `atc-auth` in Stage 0, but console's own copy of
this logic was already correct — see `src/domain/console-auth.js`). Every secret naming a downstream
service's API key (`apiKeyEnv` in `services.json`) is env-only, no rotation support beyond changing
the value and restarting — unlike `SECRETS_KEY`, which does have an online rotation
path (current + previous key, reseal, drop the old key once confirmed) precisely because it protects
data that must keep being readable through the transition, not a bearer credential swapped atomically.

## Scaling model

**B — single-node stateful.** One SQLite file per process, in-memory login rate limiter, in-memory
`AsyncLocalStorage` request context (inherently per-process, which is correct — it exists to carry
state within one request's own execution, not across instances).

## Single-node / multi-node guarantees

Running two console instances against the same database file is not supported or tested: session
touches, admin creation/role changes, and the `services.json` atomic-write path all assume a single
writer. Nothing prevents starting a second instance, but doing so is unverified and not the
deployment model this service is built for.

## Known failure modes

- Every proxied service down at once: the console itself still serves the UI and its own
  authentication; every service page shows "unreachable".
- Audit service down, or refusing the console's key or URL (401, 403, 404, redirect), while forwarding
  is configured: the console's own log entries queue in the forwarder's in-memory buffer (≤5000) and
  are dropped, oldest first, only when it is full; a refusal is logged on every attempt (5 s to 5 min
  apart). An entry the audit service finds invalid is dropped alone
  — the console's *local* audit log (its own `audit` table) is unaffected either way.
- Process killed without SIGTERM: any buffered-but-unsent audit-forwarding events for the console's
  own log are lost (not written anywhere durable before being sent; there is no outbox).
- Two instances on one database file: unverified; avoid.
- `SECRETS_KEY` missing at startup while any admin has a `totp_secret`, or a row that opens with
  neither `SECRETS_KEY` nor `SECRETS_PREVIOUS_KEY` (a rotation where the previous key was dropped
  from config too early, or a value that is not sealed at all): refuses to start (`ConfigError`,
  names the affected admin ids), not a runtime failure mode — see README.md's "Rotating SECRETS_KEY".
- A stored `totp_secret` that does not open with the configured keys at verification time (unknown
  key id, no key id, tampered, or not a sealed value): `TOTP_SECRET_CORRUPT` (500), never tried
  against the wrong key and never used as a secret — fail-closed. A missing keyring at that point
  is `TOTP_UNAVAILABLE` (503), distinguishable from a wrong code.
