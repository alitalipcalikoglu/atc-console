# Connecting services

## services.json

```json
{
  "services": [
    { "id": "atc-notify",  "type": "atc-notify",  "label": "Notify",     "url": "http://10.0.0.1:3001", "apiKeyEnv": "NOTIFY_API_KEY" },
    { "id": "atc-auth",    "type": "atc-auth",    "label": "Auth",       "url": "http://10.0.0.2:3002", "apiKeyEnv": "AUTH_API_KEY", "publicUrl": "https://api.example.com" },
    { "id": "atc-media",   "type": "atc-media",   "label": "Media (EU)", "url": "http://10.0.0.3:3003", "apiKeyEnv": "MEDIA_API_KEY" },
    { "id": "media-us","type": "atc-media",   "label": "Media (US)", "url": "http://10.0.1.3:3003", "apiKeyEnv": "MEDIA_US_API_KEY" },
    { "id": "atc-gateway", "type": "atc-gateway", "label": "Gateway",    "url": "http://10.0.0.4:3000", "metricsTokenEnv": "GATEWAY_METRICS_TOKEN" },
    { "id": "atc-audit",   "type": "atc-audit",   "label": "Audit",      "url": "http://10.0.0.5:3005", "apiKeyEnv": "AUDIT_API_KEY" },
    { "id": "atc-shortlink","type": "atc-shortlink","label": "Shortlink", "url": "http://10.0.0.6:3006", "apiKeyEnv": "SHORTLINK_API_KEY" },
    { "id": "atc-flags",   "type": "atc-flags",   "label": "Flags",      "url": "http://10.0.0.7:3007", "apiKeyEnv": "FLAGS_API_KEY", "actorSigningKeyEnv": "FLAGS_ACTOR_SIGNING_KEY" },
    { "id": "atc-scheduler", "type": "atc-scheduler", "label": "Scheduler", "url": "http://10.0.0.8:3008", "apiKeyEnv": "SCHEDULER_API_KEY" },
    { "id": "webhooks", "type": "atc-webhook-out", "label": "Webhooks", "url": "http://10.0.0.9:3009", "apiKeyEnv": "WEBHOOK_OUT_API_KEY" },
    { "id": "atc-search", "type": "atc-search", "label": "Search", "url": "http://10.0.0.10:3010", "apiKeyEnv": "SEARCH_API_KEY" }
  ]
}
```

- `id`: lower-case, unique; appears in URLs (`/atc-media/media-us`) and in the audit log.
- `type`: `atc-notify`, `atc-auth`, `atc-media`, `atc-gateway`, `atc-audit`, `atc-shortlink`, `atc-flags`, `atc-scheduler`, `atc-webhook-out` or `atc-search`. Decides the screens.
- `url`: bare origin the console calls. Private network addresses are fine and preferred.
- `apiKeyEnv` / `metricsTokenEnv`: **names** of environment variables in `.env`, never the secret itself. Missing or short (< 32 chars) values stop the process at start.
- `actorSigningKeyEnv` (flags, content, export, render): names the variable holding that service's `ACTOR_SIGNING_KEY`. `actorKeyId` (default `atc-console`): the console's key id there. See "Acting for people" below.
- `polling` (optional): `{ "enabled": true, "intervalSec": 30 }` makes the service's page, and its card on the overview, refresh at that interval while open and visible. The interval is a floor: the console times every run, keeps the last ten, and never polls faster than 1.3× the average response time (avg 10 s → effective 13 s), restarting the timer when that changes. Runs are serialised per service; a tick during a run is coalesced into one follow-up. The file gives the initial value and is never written: a change made in the UI by an admin is stored in the console's database and wins over the file from then on. Allowed interval 5–3600 s.
- Two instances of the same type show as tabs on that service's page.

Validation errors are exact: `services[3].apiKeyEnv refers to MEDIA_US_API_KEY, which is not set`.

## Dedicated keys

In each service add an entry for the console and use its secret here:

```
# notify .env
NOTIFY_API_KEYS=auth:…,gateway:…,console:6f1c…
```

For the audit service use a **read** role key (`AUDIT_API_KEYS=…,console:<secret>:read`): the console only reads events, verifies the chain and exports; it never writes there. The shortlink key needs `readwrite` (default role) because admins create and edit links from the console. The auth key needs `admin` (`AUTH_API_KEYS=…,atc-console:<secret>:admin`): unlocking an account, changing an address, removing MFA and forcing a password change are refused to a lesser key. The flags key needs `readwrite` **without** an environment scope, so the console can manage every environment. The scheduler key needs `readwrite` (default role): admins create jobs, run them on demand and cancel runs from the console. The webhook-out key needs `readwrite` too (subscriptions, tests, replays, redeliveries); your backends get their own `publish` keys there, never the console's. The search key needs `readwrite` without an index scope, so the console can manage every index.

Rotating the console's access to one service is then a change in two files and a reload, without touching other callers.

## Acting for people

Flags, content, export and render record who did something, and some refuse a person approving their own change. They take the name from the console only with proof. On the service:

```
# content .env
ACTOR_KEYS=atc-console
ACTOR_SIGNING_KEY=<openssl rand -hex 32>
```

In the console, the same secret under the name `actorSigningKeyEnv` points to:

```
CONTENT_ACTOR_SIGNING_KEY=<the same value>
```

Every request then carries `X-Actor: ayse` and `X-Actor-Signature: t=…,r=admin,v1=…`, valid for five minutes, for that service only. Use a different secret per service: the console does not start when two services share one, or when it equals an API key.

| Answer | Meaning | Fix |
|---|---|---|
| `400 ACTOR_REQUIRED` | the service expects a person, the console has no signing key for it | set `actorSigningKeyEnv` and restart the console |
| `403 ACTOR_SIGNATURE_INVALID` | the proof does not verify | compare the two secrets, `actorKeyId` and the server clocks |

Both keep their code and service name, and the page shows what to do in the interface language. Reading works without the key; only writes are refused.

## When a service is down

The overview card turns red ("Unreachable"), its navigation dot turns red, and its pages show an error box with **Retry**. Everything else keeps working; the console never depends on a service to sign you in. Yellow ("Degraded") means `/health` answers but `/ready` does not, for example a gateway with a route whose upstreams are all down.

## When a service rejects the console's key

A service that answers `401`, or a `403` with `INVALID_API_KEY` or `UNAUTHENTICATED`, to the console (its `apiKeyEnv` value is wrong or the key was rotated on one side only) is reported as `502 UPSTREAM_AUTH`, with `service` naming the entry and `upstreamCode` carrying the service's own code:

```json
{ "error": { "code": "UPSTREAM_AUTH", "message": "atc-flags rejected the console's credentials (401)", "service": "atc-flags", "upstreamCode": "UNAUTHORIZED" } }
```

Every other `403` (`FORBIDDEN`, `UPSTREAM_REJECTED`, a domain code such as a disabled live restore or a protected environment) is the service's decision about the actor or the action and is relayed as a `403` with the service's code, message and `service`; the page shows the service's message. The admin's own session is untouched: the browser signs you out only on the console's `UNAUTHENTICATED` and `TOTP_REQUIRED` codes, never on a status relayed from a service. Fix the key in the console's environment (or the service's), then **Retry**.

## Behind the scenes

| Call | Purpose |
|---|---|
| `GET /api/services` | configured services (no secrets) |
| `GET /api/services/overview` | health, readiness, latency and parsed metrics for all (used by scripts; the UI probes one service at a time) |
| `GET /api/services/:id/status` | the same for one |
| `PATCH /api/services/:id/settings { polling }` | admin only; stores the auto-refresh setting in the console's database, audited as `service.settings.update` |
