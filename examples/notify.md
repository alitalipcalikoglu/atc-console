# Operating notify

**Notify** page (one per configured notify instance).

## Reading the queue

Five counters from the service's metrics: queued, processing, sent, failed and the age of the oldest waiting message. A growing "oldest waiting" means deliveries are stuck; open the **Queued** filter and read `Last error` on the top rows.

The message table filters by status, loads more with a button, and shows attempts as `n/max`. Clicking a row opens the detail page with every field the service keeps (recipient or URL, provider id, next attempt, last error, timestamps). Template data is never shown: notify does not return it, by design.

## Retry a failed message

**Retry** appears on failed rows and on the detail page. It calls `POST /api/services/:id/atc-notify/messages/:mid/retry`, the message goes back to `queued` with attempts reset, and the audit log records `atc-notify.message.retry`. Only `failed` messages can be retried; the service answers `409` for other states and the toast shows that message.

When the mail server refused or deferred only some recipients, the message page lists them (field, address, the server's reply, **Refused** for a permanent refusal, **Deferred** otherwise). The address is shown for `to` only; the message view does not carry cc and bcc addresses. **Retry** then sends to these recipients only; everyone else already has the message.

## Undelivered events

**Undelivered events** (app bar) lists `message.*` events that could not be handed to atc-webhook-out: type, attempts, last error and data. An administrator queues one or all again after a confirmation; the console log records `atc-notify.outbox.requeue` with counts, never event content.

## Send a test message

**Send message** opens a dialog:

1. Pick a template. The data field is pre-filled with a skeleton derived from the template's JSON Schema (`appName`, URLs, numbers, the current UI language as `locale`).
2. Enter one or more recipients (comma separated).
3. Edit the JSON and press **Send**.

The message is really queued and delivered, marked `transactional: true` (it reaches an address that unsubscribed from other mail or complained; a bounced or operator-suppressed address still gets nothing). Validation failures from notify (`VALIDATION_FAILED` with the failing path) surface in the toast. Audited as `atc-notify.message.send` with template and recipients.

## Behind the scenes

| Call | Notify endpoint |
|---|---|
| `GET /api/services/:id/atc-notify/messages?status=&limit=&cursor=` | `GET /v1/messages` |
| `GET /api/services/:id/atc-notify/messages/:mid` | `GET /v1/messages/:id` |
| `POST /api/services/:id/atc-notify/messages/:mid/retry` | `POST /v1/messages/:id/retry` |
| `GET /api/services/:id/atc-notify/outbox/dead?limit=&cursor=` | `GET /v1/outbox/dead` |
| `POST /api/services/:id/atc-notify/outbox/dead/requeue` | `POST /v1/outbox/dead/requeue` |
| `GET /api/services/:id/atc-notify/templates` | `GET /v1/templates` |
| `POST /api/services/:id/atc-notify/messages` | `POST /v1/messages` |

## Suppressing an address

**Suppressions** (app bar), **Suppress address** (admin) asks for confirmation before adding one: no mail at all goes to a suppressed address until it is allowed again, password resets included. An entry marked *opted out* is a bounce or an operator's block lying over the recipient's own opt-out: **Allow mail again** says so and removes only the entry on top, the address stays blocked by the opt-out, and a second removal deletes that too.
