# atc-console

One installable SvelteKit application to watch and operate the atc-web services: notify, auth, media, gateway, audit, shortlink, flags, scheduler, webhook-out, search, ratelimit, geo, content, export, render, queue, backup, status and payments. It uses filesystem routes for both SSR pages and typed API endpoints and runs through adapter-node. Works on phones and desktops, light and dark, Turkish and English.

The console depends on nothing else to run: its own administrator accounts, sessions, two-factor authentication and audit log live in its own SQLite database. Services are reached over HTTP with dedicated API keys; a service being down shows up as a red card, not as a broken console.

Runtime dependencies include `@atc-web/atc-service-core`, `yaml`, `ajv` and `ajv-formats`; the locally bundled API reference uses `swagger-ui-dist`. SvelteKit, adapter-node and Vite produce the application build. Storage uses `node:sqlite` (Node 22.17+; SvelteKit 3 requires it).

## Run

```bash
cp .env.example .env                    # service keys, cookie/TLS settings
cp services.example.json services.json  # which services, where, which key
npm ci
npm run build                           # SvelteKit → adapter-node build/
npm run admin -- create admin # first administrator (password prompted)
npm start
```

Local development with hot reload uses one server: `npm run dev`. Set `COOKIE_SECURE=false` for plain-http development. `npm run build` creates the adapter-node application and `npm start` runs it through the thin native HTTP/HTTPS wrapper in `server.mjs`.

Production with PM2:

```bash
npm ci && npm run build
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup
```

Shutdown (SIGTERM from PM2, Docker or the shell): the listener stops accepting, idle keep-alive connections are closed, requests that still arrive (including ones that passed the listener just before SIGTERM) are answered `503 SHUTTING_DOWN` with `Retry-After: 5` and `Connection: close`, in-flight requests finish, the last console log entries are forwarded to the audit service within `AUDIT_DRAIN_MS` (default 5 s), the database is closed, the process exits 0. An unhandled promise rejection runs the same steps and exits 1. The process force-exits after `Config.forceExitMs`: the longest call it can have in flight to a service (600 s, a payments reconciliation or an audit export) plus the drain budget plus a 5 s margin, 610 s by default; PM2's `kill_timeout` (615 s) and `docker stop -t 615` exceed it, so a long operation an admin started is never cut off by the supervisor first.

Production with Docker (the image builds the adapter-node application itself):

```bash
docker build -t atc-console .
docker run -d --name atc-console -p 3004:3004 -v atc-console-data:/data -v ./services.json:/config/services.json:ro --env-file .env -e DB_PATH=/data/console.db -e SERVICES_FILE=/config/services.json atc-console
docker exec -it atc-console npm run admin -- create admin
```

The explicit storage/config values keep the container paths authoritative when a general-purpose
`.env` also contains the host defaults (`./data/console.db` and `./services.json`). The image health
check follows `PORT`; for a custom port, set and publish the same value (for example
`-e PORT=4304 -p 4304:4304`). The empty named `/data` volume is initialized for the unprivileged
`node` user. A bind-mounted data directory must likewise be writable by that user.

Tests, type check and lint (`node:test`, TypeScript, `svelte-check`, ESLint with the Svelte and TypeScript plugins; `npm test` and `npm run check` run the lint first):

```bash
npm test
npm run typecheck
npm run lint
```

## What you can do

| Area | See | Do (admin role) |
|---|---|---|
| Overview | health, readiness, latency and headline numbers of every service; cards with auto-refresh enabled tick at their own interval | refresh one service at a time (no global refresh) |
| Global search | Ctrl+K: every page, any generated id (`pay_`, `usr_`, …) straight to its detail page, audit events about any target; Audit buttons on payment, queue, monitor, file and user pages, and links back from audit events | – |
| Service pages | – | auto-refresh per service (Off / 15 s / 30 s / 1 min / 5 min), stored in the console's database |
| Notify | queue counters, messages by status, delivery errors, attempts, refused recipients, undelivered events | retry failed messages, send a test message from a template, retry undelivered events |
| Auth | users, verification state, MFA state, lockouts, sessions per device, audit trail | create user, disable/enable, delete, revoke one or all sessions, resend verification, send password reset, change email, export, anonymize, reset MFA |
| Media | files as grid or list with previews, storage numbers, the console key's usage and quota, end user column and filters, undelivered events | drag-and-drop upload (public/private), rename, switch visibility, soft delete and restore, generate signed links, create upload tickets, change a file's owner, retry undelivered events |
| Gateway | readiness per route, requests by status class, p50/p95 latency, bytes, rejections; circuit breaker state per upstream (kept across restarts), requests in flight, WebSocket tunnels and retries per route | – (gateway has no write API) |
| Audit | events pushed by every service with filters (outcome, action prefix, source, actor, target, request id, IP, time range), 24-hour statistics, event detail with metadata and hashes | verify the hash chain, export NDJSON/CSV (both recorded in the console log) |
| Shortlink | links with status, clicks, tags; 7-day overview and most clicked; per-link statistics (per day, referrers, devices, recent clicks) and QR code; per-target click split, host and country breakdown | create links (slug, expiry, click limit, tags, 301/302), edit, disable/enable, delete, download the QR as PNG, UTM mode, country/device/language targeting with weights, custom host, password, interstitial page, click webhook, reuse of an existing link (dedupe), click export as CSV or NDJSON |
| Flags | flags with kind, tags and per-environment state; environment versions and evaluation counts; per-flag history; evaluate for a given user with the reason | create flags, switch per environment, edit values, rollout percentage and targeting rules, copy between environments, archive, reshuffle, delete |
| Scheduler | jobs with schedule, next and last run, tags; failures in the last 24 h and worker state; recent runs across jobs with status filter; per-job runs; run detail with every attempt | create jobs (cron with timezone and live preview, or one-shot; target URL, method, headers, JSON body, named bearer token, timeout, retry policy), edit (only changed fields are sent), pause/resume, run now, cancel queued or retrying runs, delete |
| Webhooks | subscriptions with status, patterns, last delivery and failure counters; events and deliveries across subscribers with filters; subscription page with its deliveries; delivery page with every attempt; event page with its fan-out | create subscriptions (secret shown once), edit, pause/resume, send a test event, rotate the secret, replay a time window, redeliver, cancel, delete |
| Search | indexes with document counts, facet keys and last indexing; per-index search page with live query, sort, facet filters (kept in the URL), highlighted results and a document dialog | create and edit indexes (weights, facet keys), clear, delete, delete a document, sync a content namespace into its index |
| Rate limits | policies with windows, overrides, active subjects and 24 h allowed/denied; per-policy page with hourly decision bars (24 h / 3 d / 7 d), subject lookup showing every window's usage, top consumers per window, overrides with expiry; algorithm (sliding, token bucket, leaky bucket), dry-run denials, blocks per policy | create and edit policies (windows editor), add/edit/delete overrides (custom limits or block, note, expiry), reset a subject's usage, delete, choose the algorithm and dry run, block and lift subjects with reason and expiry, bulk counter reset |
| Geo | IP database state (type, build date, file, lookups), IP lookup with country/region/city/location/time zone/ASN, phone normalization, distance; reference tables (countries, currencies, time zones) in any language; place collections with counts; collection page with places, nearby test and JSON upload; IP flags (vpn, hosting, tor, proxy), MMDB auto-refresh state, flags and time zone files | create and edit collections, upload places, delete a place, clear, delete, reload the IP database, reverse geocoding, time zone at a coordinate, CIDR batch lookup, place search by name |
| Content | Totals (namespaces, keys, missing, blocking values, last publish), namespace list with release state; namespace page with locales and fallback chains, key table with search and missing filter, key editor with placeholder hints, releases, import report, export (draft/published, flat/nested) | create, edit and delete namespaces, add/change/delete locales, make default, edit and delete keys, import, publish, roll back (optionally restoring the draft) |
| Exports | Queue and 24 h counters (succeeded, failed, bytes, stored), job list with status badge, progress and filters by status and source; job page with progress, attempts, filters, error, e-mail state and retention time | start exports (source, format, source filters, optional e-mail), download, retry, cancel, delete |
| Render | Templates, renders/failures/average time/pages in the last 24 h; template page with the layout JSON editor and sample data, validation problems with block paths, version list | create, edit description, preview a PDF (download through the console), publish a new version, delete |
| Queues | Totals (ready, delayed, in progress, dead, oldest waiting); queue page with depth, settings, lifetime counters, messages by state with body and last error | create and edit queues, pause/resume, send a test message, redrive one or all dead letters, delete a message, purge ready/dead/all, delete a queue |
| Backups | Totals (sources, kept, stored, failing, stale); sources with newest backup, size and next due time; history with status, safety and authentication filters; media copy state per source; backup page with checksum, verification and media copy | back up now, download, verify, restore to a file or (typed confirmation) over the live database, delete (typed confirmation), compare with media and delete picked orphans (typed confirmation), import backup files |
| Status | Monitors by state, open incidents, monitor list with uptime and latency; monitor page with 24 h / 7 d / 30 d uptime, settings, check history and incidents | create and edit monitors, check now, pause/resume, delete (typed confirmation) |
| Payments | Provider and webhook state, paid and open payments, 24 h volume, outbox; payments by status; ledger balance; webhook events; payment page with refunds and ledger entries; ledger with balances; undelivered events; orphaned intents from a reconciliation | refund (amount, reason, idempotency key per dialog, danger confirmation), sync from Stripe, cancel (danger confirmation), retry undelivered events, anonymize a customer (typed confirmation) |
| API Docs | live OpenAPI 3.1 reference for Console and every configured service, fetched from each service's canonical `/openapi.yaml` | view only; request execution and authorization input are disabled |
| About | version, API contract version, real capabilities, schema version and service-core version per service, read live from each service's own `/v1/info` — never a hardcoded list, degrades gracefully (shown as unavailable) for an unreachable or too-old service | refresh |
| Console log | who did what in the console, filter by action prefix | – |
| Admins | console accounts, roles, 2FA state, last login | add, change role, disable, set password, unlock, delete |
| Account | own sessions | change password, enable/disable TOTP (QR code), sign out other sessions, theme, language |

`viewer` accounts see everything and change nothing; write buttons are hidden and the API refuses mutations with `403`.

An emptied number field is never read as 0: where the field is optional it means "unset" (the service's default, or no limit), and where it is required the form shows what is wrong and cannot be saved.

**Forms and unsaved input.** A save the service refuses leaves the dialog open with what was typed and shows the service's message in it. Edit forms send only the fields that changed. Unsaved edits in the flag panels and the content key editor survive reloads; a field changed elsewhere meanwhile is named, and a save reads the record again first instead of overwriting a newer value unread. Reloading a list, auto-refresh included, keeps the pages added with **Load more**.

## Boundaries

**Purpose:** an operator's admin UI and read/act layer over every other service.

**Responsibilities:** admin accounts with roles and TOTP 2FA; per-service HTTP clients for viewing and administering state; its own audit trail of admin actions.

**Non-responsibilities:** console ≠ source of truth for service state — every view is a live read through each service's own HTTP API, never a direct read of another service's database (confirmed: no such access exists in this codebase). Console does not implement business logic itself — it is a client of every other service's domain rules, not a domain owner. It does not proxy end-user traffic (that's `atc-gateway`'s job).

## How it connects

`services.json` lists service instances; secrets stay in `.env` and are referenced by variable name:

```json
{ "id": "atc-media", "type": "atc-media", "label": "Media (EU)", "url": "http://10.0.0.3:3003", "apiKeyEnv": "MEDIA_API_KEY" }
```

`label` is the name of that instance and is shown exactly as configured everywhere the instance appears (sidebar, page title, global search, console log), in both interface languages: it is a proper name, not a word the console translates. Pick the label in the language your operators read.

`type` is one of `atc-notify`, `atc-auth`, `atc-media`, `atc-gateway`, `atc-audit`, `atc-shortlink`, `atc-flags`, `atc-scheduler`, `atc-webhook-out`, `atc-search`, `atc-ratelimit`, `atc-geo`, `atc-content`, `atc-export`, `atc-render`, `atc-queue`, `atc-backup`, `atc-status`, `atc-payments` and selects the screens and endpoints; several instances of one type are allowed (tabs appear). `url` is the internal address the console calls; `publicUrl` is optional information for auth. The gateway needs `metricsTokenEnv` instead of an API key. The flags, content, export and render entries carry `actorSigningKeyEnv` (that service's `ACTOR_SIGNING_KEY`, for example `FLAGS_ACTOR_SIGNING_KEY`): every request to it names the signed-in admin in `X-Actor` and proves the name with `X-Actor-Signature` (HMAC-SHA256 over person, key id, service, time and console role), so records carry the person and two-person rules hold. Every service has its own secret; the console refuses to start when two share one. Without it such a service answers writes with `400 ACTOR_REQUIRED`, and the page says what to set. `actorKeyId` names the console's key id on that service when it is not `atc-console`. The auth key needs the `admin` role there: unlocking an account, changing an address, removing MFA and forcing a password change are refused to a lesser key (`403`). The file is validated at startup with precise error messages. Changing connections means a restart (`pm2 reload console`).

Each service may carry `"polling": { "enabled": false, "intervalSec": 30 }`: auto-refresh of that service's page in the UI. Admins change it from the page's app bar (Auto-refresh: Off / 15 s / 30 s / 1 min / 5 min); the console stores it in its own database, so the setting is shared by every admin and survives restarts. `services.json` is only read (a read-only mount is fine): its value applies until an admin changes it in the console, and from then on the stored one wins. There is no global refresh; each service polls at its own interval, on its own page and on the overview card, only while that page is open and the tab is visible.

One scheduler per service owns the timer: requests never overlap (a tick that arrives while a request is in flight is folded into exactly one follow-up run), every run is timed, and the last ten durations drive an adaptive interval of at least 1.3× the average (a service averaging 10 s is asked every 13 s at most, whatever the setting says). When the effective interval changes the old timer is destroyed and a new one started. The service page shows the numbers: setting, effective interval, average, last, runs, errors, coalesced ticks and a bar per request.

Every operation goes through the console's own typed API (`/api/services/:id/…`), which calls the service with the console's key. There is no generic proxy: an action exists in the console only if the service exposes it. Destructive actions ask for confirmation (deleting a user requires typing the email) and every write is recorded in the console's audit log with actor, target and IP. Secrets never reach that log: whatever names a password, secret, token or key is masked as `[set]`, custom headers keep their names only and a scheduler job's request body is left out. Upgrading redacts the entries already stored; a secret that was logged earlier is still in older database backups, in the snapshot taken before the upgrade (`console.db.pre-v6-*`) and in copies forwarded to `atc-audit`, so change queue push secrets and scheduler credentials that were saved through the console.

Request bodies are limited to 64 KiB, except where a document is carried; those routes take what the target service accepts by default: search documents, synonyms, stop-words and queries 8 MiB; render layouts and data 4 MiB; geo places, shortlink batches and locale imports 2 MiB; content key values and review decisions 1 MiB; queue messages 320 KiB; dispute evidence 256 KiB; webhook subscriptions and post-mortems 128 KiB. The search and geo upload dialogs split a large list into several requests; an upload that fails half way keeps the requests already stored. A service configured with a smaller `BODY_LIMIT` refuses with its own `413`.

Downloads relayed from a service (rendered PDFs, export files, media bytes, database backups, audit and click exports) have no total time limit: the timeout of the call covers the wait for the answer to start, then each pause between two chunks. A service that goes silent is cut off, and the connection to it is released when the browser goes away. The console log records a download when the service starts answering; the entry does not confirm that the transfer completed.

API Docs is a narrow exception for public operational metadata, not a general proxy. The authenticated Console endpoint fetches only the fixed `/openapi.yaml` path from allowlisted `services.json` entries, without a service API key, with a three-second timeout and no retries. Console reads its own root `openapi.yaml` locally to avoid loopback. Documents are fetched on demand, size-bounded, parsed and defensively checked as OpenAPI 3.1 before the browser receives them; no second contract copy or cache is maintained. Swagger UI assets are bundled locally and configured as a renderer only: remote validation, authorization persistence and all request execution are disabled.

## Configuration

Environment only; see [.env.example](.env.example) for the full list, and "How it connects" above for `services.json`. Nothing is required for a fresh install to start; `SECRETS_KEY` is needed before any admin can enrol TOTP (see "TOTP secret storage"). Notable: `COOKIE_SECURE`, `CONSOLE_REQUIRE_TOTP` (every account must enrol a second factor; until then only the account page, password change and TOTP setup work), `CONSOLE_SESSION_TTL_MIN` / `CONSOLE_SESSION_IDLE_MIN`, `CONSOLE_LOGIN_MAX_FAILURES` / `CONSOLE_LOGIN_LOCKOUT_MIN`, `SCRYPT_LOG_N`, `AUDIT_RETENTION_DAYS`, `SERVICE_TIMEOUT_MS`, `AUDIT_DRAIN_MS`, `RATE_LIMIT_MAX`, `TRUSTED_PROXIES` (addresses and CIDR ranges of the reverse proxies whose `X-Forwarded-For` and `traceparent` count, comma separated, default none; behind atc-gateway the address it connects from, never a range clients connect from; an unusable entry, or a leftover `TRUST_PROXY` or `TRUST_PROXY_HOPS`, stops the start), `TLS_CERT_PATH` / `TLS_KEY_PATH`, `HOST`, `LOG_LEVEL`, `TOTP_ISSUER`.

## Security notes

- Administrators sign in with a username (`a-z`, `0-9`, `.`, `_`, `-`, up to 64, stored lower-cased); admin accounts carry no email. Passwords: scrypt (`SCRYPT_LOG_N`), any non-empty password up to 256 characters, no other strength rules. Lockout after `CONSOLE_LOGIN_MAX_FAILURES` wrong passwords or codes, counted per account across all its sign-ins; a lockout refuses the second step too and ends every half-finished sign-in; once a lockout has run out the count starts again. Login attempts rate-limited per IP.
- Sessions: server-side, opaque cookie (`HttpOnly; SameSite=Strict; Secure`), absolute (`CONSOLE_SESSION_TTL_MIN`) and idle (`CONSOLE_SESSION_IDLE_MIN`) expiry. Password change signs out other sessions.
- TOTP (RFC 6238, Google Authenticator compatible) with replay protection; disabling needs password and a valid code. Recommended for every admin: the console holds every service key. The secret is sealed at rest (AES-256-GCM, `SECRETS_KEY`) — see "TOTP secret storage" below.
- Access control: roles `admin` and `viewer`, plus an optional per-account service scope (Admins page): a limited account sees and reaches only the services it is given and cannot manage accounts. Downloads that can carry personal data (backups, export files) are admin-only. `CONSOLE_REQUIRE_TOTP=true` makes a second factor mandatory: until an account has enrolled, only the account page, password change and TOTP setup work. A non-blocking hint flags weak passwords when one is set.
- CSRF: every mutating request must carry `X-Console-Request: 1`, which cross-site pages cannot add; cookies are `SameSite=Strict` as well.
- Service keys never reach the browser. Media previews and downloads are streamed through the console; a single byte range is forwarded so players can seek, and media bytes and QR images carry a short private cache lifetime.
- Strict Content-Security-Policy on every page (`script-src 'self'` plus a per-response nonce for SvelteKit bootstrap scripts, no remote sources, `frame-ancestors 'none'`). Security headers on every response (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin`, HSTS with TLS); API and authenticated HTML responses are `no-store`.
- The file-bytes proxy renders only raster image types inline; anything else (SVG, PDF, HTML) is delivered as `application/octet-stream` attachment inside a sandboxed CSP, so a hostile upload cannot run on the console's origin.
- The first administrator is created from the server's command line; there is no sign-up page.
- Container runs as the unprivileged `node` user.

## TOTP secret storage

`totp_secret` is sealed at rest with `SecretBox` (`@atc-web/atc-service-core/secrets`, AES-256-GCM,
authenticated encryption — not a hand-rolled cipher). The key comes from `SECRETS_KEY` (env, 32
bytes hex) and is never stored in the database; a leaked database file alone reveals no TOTP secret.
`Totp.verify`'s comparison and timing (constant-time, ±1 step window) are unchanged — the seal/open
step happens entirely outside that function, at the point the secret is written or read, so
verification behaves exactly as it always did once it has the opened secret.

Sealed values use `v2.<keyId>.<iv>.<ciphertext>.<tag>`: the value carries its own key id, so
`TotpKeyring` (`src/crypto/totp-keyring.js`) opens it with exactly the current or previous key it
names, and rejects anything else.

**Every TOTP secret is sealed.** Enrolment seals the secret with the current key the moment it is
stored, and every read goes through `TotpKeyring`; there is no plaintext form. `SECRETS_KEY` is
required whenever any admin has a TOTP secret: if one exists and `SECRETS_KEY` is not set, **the
service refuses to start** with a `ConfigError` naming the admin ids. On a fresh install with no
enrolled admin it is needed only once someone calls `POST /api/me/totp/start` (enrolment refuses
with `TOTP_UNAVAILABLE` (503) if the key is not set then). A stored value that does not open with
the configured keys (not a sealed value, sealed under an unknown key, or tampered) fails the TOTP
step with `TOTP_SECRET_CORRUPT` (500); it is never used as a secret.

### Rotating `SECRETS_KEY`

Rotation is supported online — no admin needs to disable and re-enrol TOTP.

1. Generate a new key: `openssl rand -hex 32`. Call it K2; the currently configured `SECRETS_KEY` is K1.
2. Set `SECRETS_KEY=<K2>` and `SECRETS_PREVIOUS_KEY=<K1>`, restart the console.
3. On that start, `AdminStore.reseal()` runs automatically, before the server accepts requests:
   every `totp_secret` sealed under K1 is resealed under K2, in one transaction — every row or none.
   A row that opens with neither key stops the start with a `ConfigError` naming that row; nothing
   is changed, generated or dropped. A row already under K2 is left untouched, so a restart is a
   no-op. TOTP verification keeps
   working throughout — a value not yet resealed still opens via `SECRETS_PREVIOUS_KEY` in the
   meantime; nothing about this is disruptive to a signed-in admin mid-rotation.
4. Confirm the reseal completed: every start logs one `reseal` line with `resealed: <n>` (level `info`).
   A start that succeeds has every row under K2; `n` is how many it had to move, `0` from then on.
5. Once confirmed, remove `SECRETS_PREVIOUS_KEY` and restart. K1 is now fully retired — nothing in
   this database needs it anymore.
6. If you skip step 5 and leave `SECRETS_PREVIOUS_KEY` set indefinitely: harmless but pointless once
   reseal has completed (nothing is sealed under it anymore to fall back to), and it does mean K1
   must stay available in your secret store for no operational reason.

**If you discard K1 before reseal has actually completed** (skipped step 3/4, or it failed and you
didn't notice — check for a `ConfigError` at startup, which is exactly what should stop you here):
every `totp_secret` still sealed under K1 becomes permanently unrecoverable, the same unrecoverable
state a lost single key always was. There is no support for re-keying a value whose only key is gone
— the recovery is to clear the second factor on the server and enrol again (both columns: with only the
secret cleared, sign-in still asks for a code and no code can work):

```bash
sqlite3 data/console.db "UPDATE admins SET totp_secret = NULL, totp_enabled_at = NULL WHERE username = 'ali'"
```

**Backups and old keys.** A backup taken *before* a rotation completes contains ciphertext sealed
under K1 (and possibly K2, mid-rotation) — restoring it needs whichever of those keys were live at
the time, not necessarily today's `SECRETS_KEY`. Keep a retired key (K1, etc.) alongside any backup
snapshot taken before you removed it from live config, for exactly as long as you might restore that
snapshot — once a key is gone from *both* live config and your backup's own records, a TOTP secret
sealed only under it is unrecoverable from that backup, by design (that is what "removed" means for a
symmetric key). The same holds for a single key that was never rotated.

## PWA

Installable (manifest, icons for iOS and Android, standalone display). The service worker caches only generated immutable build assets and explicitly public static assets. Navigations, authenticated SSR HTML and `/api` always use the network; protected content is unavailable offline. It owns only its own `atc-console-static-` caches. A new deployment still produces the "new version ready" prompt.

## Visual checks

Every UI change is checked in a browser at desktop and 375 px widths before it is committed. `npm run smoke:browser` exercises the canonical adapter-node application, runs the overflow probe on the main pages at 1280 and 375 px (it fails on page overflow, any `nested` entry or a menu outside the viewport) and captures the established responsive, navigation, theme, localization, toast, docs and PWA checks. It then runs `scripts/verify-console-ui.mjs` against fixture services: two instances of one service type, late and slow answers, nested dialogs, the confirmation in front of consequential actions and the phone menu. `scripts/verify-console-pages.mjs` opens every route under `src/routes` with data, with nothing to list and with failing requests, at both widths and in parallel tabs: no console errors with data, the probe clean including every menu at the bottom edge of the screen, `Empty` and `ErrorBox` where they belong. A new route needs an entry in `scripts/lib/page-routes.mjs` (`npm test` fails without it); its data comes from `scripts/lib/fixtures/`, sampled from the services' OpenAPI documents. `M7_ARTIFACT_DIR=<dir>` keeps the screenshots, `PAGES_DIALOGS=1` adds every dialog a button opens (its layout is probed and its save is refused, which has to show in the dialog and leave the fields as they were), `PAGES_LANG=tr` and `PAGES_THEME=dark` change the language and theme of the run, `PAGES_ONLY=<substring>` runs a subset. The three runs go side by side. For layout, evaluate `scripts/overflow-probe.js`'s `probe` in the page: it reports page overflow, every element that spills out of its parent box (`nested`), whether scrolling tables show their fade hint, and any open menu or help bubble that leaves the viewport (`menus`; open it first). Any `nested` or `menus` entry is a bug. The same command also runs `scripts/verify-components.mjs`: the shared components with logic of their own (Dialog, Confirm, RowMenu, LoadMore, Switch, CopyButton, Tags, LimitsEditor), each mounted alone and used with real clicks and keys.

## Help tips and API links

Every page title, form dialog and form field has a small "?" (`HelpTip`, `FieldLabel`) that explains it: what the page or form is for, and for a field its meaning, format, limits and default, taken from the service's README and OpenAPI document. Tips open on hover, keyboard focus and tap, close with Escape, and stay inside the viewport. Interface texts and tips live in `src/lib/client/i18n/`, one file per area (shared, console and one per service), in English and Turkish; `test/i18n.test.js` fails on a key that differs between the languages, is written twice, is missing or is no longer used. Every service page also has an app-bar link to that service's API reference (`ApiDocsButton`). `test/help-tips.test.js` fails when a form control in `src/lib/pages` has no tip, a page or dialog has no help text, a service page lacks the API link, or a help key is missing in either language: a new form field needs its tip in the same change.

## Code layout

SvelteKit filesystem routes are the application boundary. `src/lib/server/runtime.js` owns process-scoped resources and `server.mjs` is only the adapter-node process wrapper.

| Class | File | Role |
|---|---|---|
| `ConsoleRuntime`, `Runtime` | `src/lib/server/runtime.js` | Process resources, startup and graceful shutdown integration |
| `Config` | `src/config.js` | Validated environment |
| `Database` | `src/db.js` | SQLite connection, migrations, transactions |
| `PasswordHasher`, `OpaqueToken`, `Totp`, `TotpKeyring` | `src/crypto/` | scrypt, session tokens, RFC 6238, current/previous key rotation over `SecretBox` |
| `AdminStore`, `SessionStore`, `AuditStore` | `src/store/` | Persistence |
| `ConsoleAuth`, `AdminService`, `ConsoleError` | `src/domain/` | Sign-in, 2FA, sessions; admin management; error codes |
| `ServiceRegistry`, `ServiceClients`, `OpenApiDocuments`, `*Client`, `PrometheusText` | `src/services/` | services.json, typed clients per service, live OpenAPI aggregation, metrics parsing |
| SvelteKit endpoints | `src/routes/**/+server.ts` | Explicit API/operational routes |
| SvelteKit pages/layouts | `src/routes/**/+page.svelte`, `+layout.svelte` | SSR pages and filesystem navigation |
| Server helpers | `src/lib/server/` | Auth, validation, response and streaming helpers |
| Client modules/components | `src/lib/client/`, `src/lib/components/`, `src/lib/pages/` | Browser behavior and page composition |
| `RateLimiter`, `Maintenance` | `src/` | Login throttling, hourly purge |
| `AdminCli` | `scripts/admin.js` | Create/list/reset administrators |

## Conventions

- Lists answer `{ items, nextCursor }`; pass `nextCursor` back as `cursor`. The console's own lists (admins, sessions, services, docs) are complete (`nextCursor: null`); the activity log pages newest first and carries `seq` (its log position). Every relayed service list uses the same parameters, so the console never sends `before` or `offset`. Cursors are opaque (1 to 4096 characters): the console passes `nextCursor` back verbatim and never builds, parses or shows one.
- Admin accounts have `adm_<time><random>` ids (the platform's one id format); the upgrade maps existing UUIDs and ends open sessions once.
- The console's own API does not cache answers by `Idempotency-Key`. It forwards `X-Actor` to every service, so a service that replays by key scopes the stored answer to the signed-in person; refunds send one key per opened dialog.

## Examples

Scenario walkthroughs for every feature live in [examples/](examples/README.md).

## Out of scope by design

- Editing service configuration from the UI: connections and secrets stay in files on the server.
- Single sign-on for the console itself (the console must work when auth is down).
- Editing gateway routes: the gateway reads `routes.json` from disk; the console shows what it reports.

## Forwarding the console log to the audit service

When an `atc-audit` service is configured in `services.json` with a key that has the write role, every console log entry (sign-ins, admin management, every write done through the console) is also sent to it as `atc-console.<action>` with the admin as actor and the affected entity as target, so one hash-chained history covers the services and the people operating them. Forwarding is buffered in memory (at most 5 000 entries, then the oldest is dropped) and never slows down the console. While the audit service is down, or refuses the console (`401`, `403`, `404`, a redirect), the entries wait and the log shows an error per attempt, 5 s to 5 min apart; an entry the audit service finds invalid is dropped alone. The entries stay in the console's own log regardless.

## Scaling model

Single-node stateful: one process, one SQLite file for admins/sessions/its own log, an in-memory
login rate limiter, and an `AsyncLocalStorage`-based request context (post-production Phase 5: the
shared `@atc-web/atc-service-core/request-context` primitive every backend uses, not a local copy) —
inherently per-process, not something that needs to be shared. Two instances against the same
database file are not a supported deployment.

## Observability

Forwards its own request id (`X-Request-Id`) and a `traceparent` on every outbound call it makes to
a service, via `RequestContext#propagationHeaders()` in `src/services/client.js`, so no route
handler threads either through by hand. The request id is always self-generated
(`requestIdHeader: false` — unlike the gateway, there is no upstream proxy header worth trusting for
it). The trace is self-generated by default too, but — unlike before post-production Phase 5 —
console now *can* adopt a trusted inbound `traceparent`, gated on `TRUSTED_PROXIES`
(default empty, since a browser reaches console directly with no proxy in front of it); see
[OBSERVABILITY.md](../atc-stack/docs/OBSERVABILITY.md). No `/metrics` of its own — it reads other
services'.

## Backup / restore

Back up the console's own database (admins, sessions, its log, auto-refresh settings) and `services.json` together;
restoring either alone leaves the connection list momentarily out of date but not unsafe.
`stack backup`/`stack restore` from the workspace root (see `atc-stack/docs/UPGRADE.md`) captures both
together. On every start, before applying a pending migration to an existing database, the service
itself also snapshots the database file to `DB_PATH.pre-v<N>-<timestamp>` (directory overridable
with `DB_BACKUP_DIR`) — a manual last resort if `stack restore` is unavailable.

**Rollback limitations:** none of the migrations are reversible; to roll back, restore the
pre-migration copy (or a `stack backup` snapshot taken before the upgrade) and run the previous
version of this service against it.

See [docs/READINESS.md](docs/READINESS.md) for the full contract.

## License

MIT, see [LICENSE](LICENSE).
