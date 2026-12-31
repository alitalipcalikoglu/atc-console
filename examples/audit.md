# Console log

**Console log** page (the console's own audit trail, not the audit service): every action performed through the console, newest first, with actor username, action, target, details and IP.

Details never hold a secret: a password, secret, token or key reads `[set]` (`null` means it was removed), custom headers are listed by name, and the request body of a scheduler job is left out. Viewers can read this log.

## What is recorded

| Prefix | Examples |
|---|---|
| `login.` / `logout` | `login.succeeded` (with `{ totp: true }` when 2FA was used), `login.failed` with reason (`unknown_username`, `bad_password`, `bad_totp`, `locked`, `disabled`) |
| `password.` / `totp.` / `sessions.` | own-account changes |
| `admin.` | created, updated (with the patch), password_reset, unlocked, deleted |
| `atc-notify.` | `message.retry`, `message.send` (template, recipients) |
| `atc-auth.` | `user.create`, `user.update`, `user.delete`, `user.sessions.revoke_all`, `user.session.revoke`, `user.resend_verification`, `user.password_reset_email` |
| `atc-media.` | `file.upload` (name, size), `file.update`, `file.delete`, `file.restore`, `ticket.create` |
| `service.` | `settings.update` (auto-refresh change, with the new `polling` value) |
| `atc-audit.` | `chain.verify` (result), `events.export` (format and filter) on the audit service pages |
| `atc-shortlink.` | `link.create` (url), `link.update` (patch), `link.delete` |
| `atc-flags.` | `flag.create` (kind), `flag.update` (patch), `flag.delete`, `env.update` (environment and patch), `env.copy` (from, to) |

Reads are not recorded; writes always are, including failed attempts to sign in.

## Filtering

Quick chips (`login`, `admin.`, `notify.`, …) or type any prefix into the filter. Paging is by **Load more**.

## Retention

Rows older than `AUDIT_RETENTION_DAYS` (default 365) are purged hourly. Export before that if you need longer:

```bash
sqlite3 -json data/console.db "SELECT * FROM audit ORDER BY id" > audit-$(date +%F).json
```

## Behind the scenes

`GET /api/audit?limit=50&action=atc-auth.&cursor=<nextCursor>` → `{ items, nextCursor }`; each entry carries its log position as `seq`. Viewers can read the log too.
