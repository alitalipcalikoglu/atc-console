# Operating the audit service

**Audit** page (one per configured `atc-audit` service): the events every service pushed to the [atc-audit](https://github.com/alitalipcalikoglu/atc-audit) log, with filters, statistics, chain verification and export. The console holds a read-only key; nothing here writes to the log.

## Numbers at the top

| Card | Source |
|---|---|
| Total events, last hour | the service's `/metrics` |
| Last 24 hours, Failures, Denied | `GET /v1/stats?hours=24` on the service |
| Chain head | `audit_chain_head_seq`; after **Verify chain** the card shows *Chain intact* or *Chain broken* |
| Database | size and age of the oldest record |

Below them, for the same 24-hour window: top actions, top failures (failed or denied), events by source, most active actors. Every entry is a shortcut: clicking an action sets the action-prefix filter, a source toggles the source filter, an actor filters by that actor.

## Filtering

- Segmented control: **All / Success / Failure / Denied**.
- Action prefix box: `atc-auth.` shows everything under `atc-auth`, `atc-auth.login` exactly that action.
- **Filters** opens the rest: source, actor type/id, target type/id, request id, IP, from/to. The badge on the button counts active filters; **Clear filters** resets them.
- Filters live in the URL, so a filtered view can be bookmarked or sent to a colleague: `/atc-audit/atc-audit?actionPrefix=atc-auth.&outcome=failure&actorId=u_1001`.

Typing waits 300 ms before querying. Paging is **Load more** (keyset cursor from the service, stable while new events arrive).

## Event detail

Click a row. The page shows outcome, action, event and receipt time, source, actor, target, IP, user agent, request id, client id, the metadata as formatted JSON (values the service redacted show as `[REDACTED]`), and the event's hash and previous hash with copy buttons.

Three links pivot from one event to the related list: **Events of this actor**, **Events on this target**, **Events in the same request**.

## Verifying the chain

**Verify chain** in the app bar asks the service to recompute every hash from its oldest kept event to the head (`GET /v1/chain/verify`). A green toast reports how many events were checked; a red one names the first broken position and the reason (`hash mismatch at seq N` or `seq N is missing`). The result also colours the *Chain head* card. The check is recorded in the [console log](audit.md) as `atc-audit.chain.verify` with the outcome.

The **Chain verification** panel then stays on the page. Events that a plain read does not reproduce are listed in two separate groups: **Proven unchanged** (the service rebuilt the original text, shown per column) and **Acknowledged** (a person accepted the content: who, when, why, and the acknowledgement event). When verification is broken, an admin gets **Acknowledge event N** for the first broken event: compare it with the sender's own records, write the reason (required, kept in the chain for good) and confirm; verification runs again. The service decides what can be acknowledged and its refusal is shown as is (`EVENT_NOT_FOUND`, `NOT_ACKNOWLEDGEABLE`: treat the latter as tampering). The console's audit key needs the `admin` role. The console log records it as `atc-audit.chain.acknowledge` with the seq and reason.

On very large logs the service caps one call at `VERIFY_MAX_ROWS` (default 100 000) and answers `RANGE_TOO_LARGE`; verify in ranges from the command line in that case, see the service's own examples.

## Exporting

**Export** opens a dialog: it names how many filters are active, lets you choose **NDJSON** or **CSV**, and **Download** streams the result through the console (`GET /api/services/:id/atc-audit/events/export?…`). The current filters apply; events come oldest first; the service stops at `EXPORT_MAX_ROWS`, so split long ranges with from/to. Every export is written to the console log as `atc-audit.events.export` with the format and the filter used.

## Auto-refresh

The page and its overview card refresh on the service's own schedule (changed from the app bar by admins; `polling` in `services.json` is the initial value). One run reloads the list, the statistics and the numbers together; the service-level timing panel shows how long the audit service takes to answer.

## Behind the scenes

| Call | Purpose |
|---|---|
| `GET /api/services/:id/atc-audit/events?…` | filtered list; the console forwards only known filter names |
| `GET /api/services/:id/atc-audit/events/:eventId` | one event |
| `GET /api/services/:id/atc-audit/stats?hours=24` | window aggregates |
| `GET /api/services/:id/atc-audit/chain/head` | `{ seq, hash }` |
| `GET /api/services/:id/atc-audit/chain/verify?fromSeq&toSeq` | recompute; audited |
| `POST /api/services/:id/atc-audit/chain/acknowledgements` | `{ seq, reason }`; admin only, audited |
| `GET /api/services/:id/atc-audit/events/export?format=csv&limit=&cursor=&…` | streamed download inside a sandboxed CSP; `X-Next-Cursor` forwarded; audited |
| `GET/POST /api/services/:id/atc-audit/holds`, `DELETE …/holds/:holdId` | legal holds; writes are admin only and audited |
| `GET /api/services/:id/atc-audit/chain/anchors` | signed anchors |

## v1.41: filters, export pages, retention page

- Extra filters: **Received from / before** (the audit service's own receive time, which a writer cannot choose) and **Order**: *Ingestion order* (default) or *Event time*.
- **Export** is a dialog: format, **rows per page** and an optional **resume cursor**. The file downloads through the console; when the page was full, the dialog shows the continuation cursor (from the `X-Next-Cursor` response header, since a trailer cannot be read by the browser) with a copy button and **Continue from this cursor**, which repeats the export with the same filters from where it ended. The service caps rows at its `EXPORT_MAX_ROWS`. A page counts as full at the requested rows or at the service's cap, whichever is smaller.
- **Retention** page (app bar button): retention days, legal holds, events held, kept longer, expired but kept, and per-source retention; **Legal holds** (admin: add with source, range and reason; release from the row menu (⋯), with the hold id typed to confirm; the table never scrolls sideways on a phone, the hold id shows on wider screens); the **chain** panel shows the last scheduled self-check (ok or failed, time, seq) and the **signed anchors** list with a per-anchor JSON download that can be verified with the service's public key.

Pitfall: adding and releasing holds needs the console's audit key to have the `admin` role (`readwrite` is refused with `403`).

Viewers can read everything on this page; acknowledging an event, like holds, is for admins. Errors from the service (`UPSTREAM_UNREACHABLE`, `RANGE_TOO_LARGE`, …) show in an error box with **Retry**.
