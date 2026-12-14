# console examples

Walkthroughs for every feature of the admin console. Screens are described as the admin sees them; the underlying HTTP calls (`/api/…`) are named so you can script them too.

| Example | Shows |
|---|---|
| [First run and sign-in](first-run-and-sign-in.md) | Creating the first administrator, signing in, cookies and lockout |
| [Access control](access-control.md) | Per-account service scope, mandatory two-factor, weak-password hint, admin-only downloads |
| [Two-factor authentication](two-factor.md) | Enrolling with a QR code, the second step at sign-in, replay protection, disabling |
| [Admins and roles](admins-and-roles.md) | Adding admins and viewers, what each can do, the last-admin guard |
| [Global search and cross links](global-search.md) | Ctrl+K search for pages and ids, Audit buttons, links back from audit events |
| [Connecting services](connecting-services.md) | `services.json`, dedicated keys, several instances, what breaks when a service is down |
| [Operating notify](notify.md) | Reading the queue, retrying failures, sending a test message |
| [Operating auth](auth.md) | Finding a user, revoking sessions, disabling, resending emails, deleting |
| [Operating media](media.md) | Uploading, previews, visibility, signed links, delete and restore, tickets |
| [Watching the gateway](gateway.md) | Upstream health per route, traffic and latency table |
| [Operating the audit service](audit-service.md) | Filtering events, statistics, event detail, verifying the chain, exporting in pages with a resume cursor, legal holds, signed anchors, retention |
| [Operating shortlink](shortlink.md) | Creating and editing links, statistics, QR codes, disabling and deleting |
| [Operating flags](flags.md) | Creating flags, switching per environment, rollouts and rules, evaluating for a user, history |
| [Operating the scheduler](scheduler.md) | Creating jobs with a cron preview, target keys, running now, reading runs and attempts, pausing, cancelling |
| [Operating webhooks](webhook-out.md) | Subscriptions and their one-time secret, test events, rotation, replay, deliveries and redelivery |
| [Searching from the console](search.md) | Indexes, the search page with facets and highlights, typo tolerance, synonyms, stop-words, numeric filters, integrity and optimize |
| [Rate limits from the console](ratelimit.md) | Policies and windows, decision charts, subject lookup and reset, overrides and blocks |
| [Geo from the console](geo.md) | IP, phone and distance lookups, the IP database, reference tables, place collections and nearby search |
| [Queues from the console](queue.md) | Queue depth and settings, browsing messages by state, sending a test message, redriving dead letters, purge and delete |
| [Backups from the console](backup.md) | Sources and schedule, backing up now, history, download with checksum, verify, restore to a file or the live database, delete; media copy, reconcile, re-encrypt, WAL segments |
| [Status from the console](status.md) | Monitors and their state, open incidents, check history, check now, creating, editing, pausing and deleting monitors, maintenance series, post-mortems, alert routing |
| [Payments from the console](payments.md) | Provider state, payments by status, ledger balance, webhook events, refunding, syncing and cancelling a payment |
| [Render templates from the console](render.md) | Template list, the layout editor with sample data, PDF preview through the console, publishing versions, delete |
| [Exports from the console](export.md) | Starting an export with source filters, following progress, download, cancel, retry and delete |
| [Content from the console](content.md) | Namespaces, locales and fallback chains, the key editor with placeholder checks, import/export, publish and rollback |
| [Console log](audit.md) | What the console records about its own admins, filtering, retention |
| [Installing as an app and updates](pwa.md) | Install on phone/desktop, offline behaviour, update prompt, theme and language |
| [Operations](operations.md) | Health, environment, PM2, Docker, TLS, backups |
