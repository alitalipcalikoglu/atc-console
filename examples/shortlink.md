# Operating shortlink

**Shortlink** page (one per configured `atc-shortlink` service): every short link with its state and clicks, a 7-day overview, and per-link statistics with the QR code. Admins create and change links here; viewers see everything.

## Numbers at the top

| Card | Source |
|---|---|
| Active links (inactive below) | the service's `/metrics` |
| Clicks (last hour below) | `/metrics`; lifetime counted clicks, bots excluded |
| Last 7 days | `GET /v1/stats?days=7` |
| Uptime | `/metrics` |

**Most clicked · last 7 days** lists the top links of the window with the destination host; each entry opens the link.

## Finding a link

- Segmented control: **All / Active / Disabled / Expired / Limit reached**.
- Search box: substring of the code or the destination URL.
- Tag box: one tag exactly.
- The table shows code (with a copy button for the short URL), destination, status, clicks (and the limit as `70 / 100`), tags, last click and creation time. Filters live in the URL.

## Creating a link

**Create link** in the app bar. Only the destination is required. Optional: short code (3–64 characters; random when empty), expiry (local time, sent as ISO), click limit, tags (comma separated), note, and **Permanent redirect (301)**. On success the console opens the new link's page and shows its code.

**Batch create** (app bar) takes one destination per line, optionally followed by a code, plus tags and the redirect kind for all of them, up to 500 per batch and 2 MiB per request. The dialog then shows every line with its new code or the service's reason for refusing it (code taken, host not allowed); the good lines are created even when others fail. Audited as `atc-shortlink.link.batch` with the counts.

Errors from the service are shown in the open dialog, which keeps what was typed: `"promo" is already in use`, `host "evil.test" is not allowed`, `expiresAt must be in the future`.

## Link page

- Header: status badge, `301`/`302`, tags; the short URL (opens in a new tab, copy button); destination; clicks and remaining clicks; last click; expiry; note; who created it and when; the `+` preview page.
- **QR code**: PNG rendered by the service and relayed through the console (`GET /api/services/:id/atc-shortlink/links/:code/qr.png`), with a **Download PNG** button. For print, use the service's SVG output directly (`https://s.example.com/<code>/qr`).
- **Last 30 days**: clicks, unique visitors, bots, mobile/desktop split; clicks per day as bars; referring sites (`direct / QR` for none); the 20 most recent clicks with device, referrer and the anonymised visitor hash.

Actions in the app bar (admins): **Edit** (destination, expiry, limit, tags, note, 301/302), **Disable** / **Enable**, **Delete** (asks you to type the code; the click history goes with it). Every write is recorded in the [console log](audit.md) as `atc-shortlink.link.create|update|delete`.

## Reading the statistics

- `Clicks` on the link is the lifetime counter without bots; the 30-day cards come from the click log and can be smaller after retention.
- Scans of a printed QR code appear as `direct / QR` with mobile devices. Create one link per channel to compare channels.
- A `301` link under-reports: browsers cache the redirect for a day.

## Behind the scenes

| Call | Purpose |
|---|---|
| `GET /api/services/:id/atc-shortlink/links?status&q&tag&limit&cursor` | list |
| `POST /api/services/:id/atc-shortlink/links` | create; admin; audited |
| `GET /api/services/:id/atc-shortlink/links/:code?days=30` | link plus statistics in one response |
| `PATCH` / `DELETE /api/services/:id/atc-shortlink/links/:code` | edit / delete; admin; audited |
| `GET /api/services/:id/atc-shortlink/links/:code/qr.png?scale=6&margin=2` | PNG relay inside a sandboxed CSP |
| `GET /api/services/:id/atc-shortlink/stats?days=7` | overview |

The console never relays SVG from the service; QR codes are shown as PNG only.

## Options, targeting, export and dedupe (v1.39)

The link form adds, beyond the destination:

- **UTM**: pass through, strip, or fixed (up to six `utm_*` values).
- **Targeting**: rows of destination, country, device, language and weight. Visitors matching several rows are split by weight; the link's own URL serves everyone else. The detail page shows clicks per target and the country ranking.
- **Batch create** takes one destination per line (a second word is the wanted code) and shares every other single-create setting (expiry, click limit, tags, note, redirect kind, UTM, targets, host, password, interstitial, click webhook, dedupe) across the lines; the result table lists each line's code or error.
- **Host**: a select over the hosts the service reports in `GET /v1/info` (relayed as `GET /api/services/:id/atc-shortlink/info`); the first entry is the main host, which a link stores as no domain. A stale host on an old link stays selectable so an edit does not drop it. The list page gets a host filter and a per-host panel once more than one host serves links.
- **Password** (write-only; on edit choose keep, change or remove), **interstitial page**, **click webhook URL** (HTTPS; the service answers `WEBHOOKS_DISABLED` when it has no secret).
- **Reuse an existing link** (create only): when a link with the same URL and options exists the service answers 200 with `deduplicated: true` and the console opens that link instead.
- **Export clicks** (detail page): CSV or NDJSON, optional from/until, streamed through `GET .../links/:code/clicks/export?format=&from=&to=`.

Recorded: `atc-shortlink.link.create` or `.dedupe` (with the list of options and `passwordSet`, never the password), `atc-shortlink.clicks.export`; an update that sets a password logs `"[set]"`.
