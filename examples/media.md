# Operating media

**Media** page: counters (files, unique objects, stored bytes, uploads, downloads), an upload area, and files as a grid with thumbnails or as a table (the choice is remembered).

The table and the file page show each file's **owner** (the API key that uploaded it: the console, atc-backup, atc-render, atc-export …); the console's key is an admin key in media (`ADMIN_KEYS`), so it sees every owner's files. Type a key id in the owner box and press Enter to narrow the list.

The table also shows each file's **end user**. Two more filters narrow by it: an end user id (kept out of the page address) or **Without an end user**; they exclude each other. **Console key storage** shows what the console's own key stores against its quota, what waits in trash and its upload limit (`GET /v1/usage`); other keys have their own numbers.

**Quarantine** (the ⋯ menu) lists uploads the virus scan rejected (name, the signature ClamAV reported, owner, size, when). They are never served; **Delete** (admin, typed confirmation with the quarantine id) removes one, the rest go after `QUARANTINE_DAYS`. The console log records `atc-media.quarantine.delete`.

## Upload

Drop files on the dashed area or click it to pick. Choose **Private** (default) or **Public** first. Each file uploads with a progress bar and appears at the top when done. Images are re-encoded by media (orientation applied, EXIF removed); the toast shows the stored name.

Uploads stream through the console (`PUT /api/services/:id/atc-media/files`), so the browser never needs a media key. Media's own limits apply: type allow-list (`415`), size (`413`), pixel bomb guard (`422`); the toast relays the service's message.

Files above 8 MiB go up in chunks. A failed chunk is sent again up to twice. When `complete` answers `409 UPLOAD_INCOMPLETE` with `details.missing`, only those chunks are sent again. A `507` (`STORAGE_FULL`: the volume is nearly full; `QUOTA_EXCEEDED`: the owner's quota is used up) stops at once: nothing is retried, the session is aborted, the remaining files are not sent and the page says what to do.

## Previews

Thumbnails and the preview on the file page are fetched through `GET /api/services/:id/atc-media/files/:fid/bytes/:variant`, which asks media for a short-lived signed URL and streams the bytes. Private files therefore preview fine without exposing anything public.

The relay forwards one byte range, so a video or audio preview can seek:

```http
GET /api/services/atc-media/atc-media/files/f_123/bytes/original
Range: bytes=0-1023

HTTP/1.1 206 Partial Content
Content-Range: bytes 0-1023/52428800
Accept-Ranges: bytes
Cache-Control: private, max-age=300
```

A range past the end answers `416` with `Content-Range: bytes */<size>`. Multi-range requests (`bytes=0-1,4-5`) are not forwarded; the whole file comes back with `200`. Responses are cached by the browser only (`private`) for five minutes, so reopening a file page does not download its preview again; QR images use one hour.

## File page

Type, size, dimensions, SHA-256, created; then **Links**: for public files the stable URLs of the original and every variant, for private files **Generate signed link** with a validity in seconds (default 900, max 7 days). Every link has a copy button.

Actions: **Rename** (extension stays consistent with the real type), **Public/Private** toggle, **Change owner** (⋯, admin) gives the file to another API key and/or end user; an empty end user gives it to the key itself. It asks first: the new owner's quota applies and the previous owner loses access. **Delete** (confirmation; the file disappears from lists at once, bytes are removed after media's grace period). A deleted file's page offers **Restore** while the grace period lasts.

## Undelivered events

**Undelivered events** (the ⋯ menu) lists `file.*` events that could not be handed to atc-webhook-out: type, attempts, last error and data. An administrator queues one or all again after a confirmation (`{"seqs":[7]}` or `{"all":true}`).

Recorded in the console log: `atc-media.file.assign` (owner key and whether there is an end user, never the user's id) and `atc-media.outbox.requeue` (counts).

## Upload tickets

`POST /api/services/:id/atc-media/tickets` creates a single-use direct-upload address for a browser (see the media service's own examples). The console exposes this for scripting and testing; the audit log records `atc-media.ticket.create`.

## Behind the scenes

| Call | Media endpoint |
|---|---|
| `GET /api/services/:id/atc-media/files?limit=&cursor=` | `GET /v1/files` |
| `GET /api/services/:id/atc-media/files/:fid` | `GET /v1/files/:id` |
| `PUT /api/services/:id/atc-media/files?visibility=&name=` | `PUT /v1/files` (streamed) |
| `PATCH /api/services/:id/atc-media/files/:fid` | `PATCH /v1/files/:id` |
| `DELETE /api/services/:id/atc-media/files/:fid` | `DELETE /v1/files/:id` |
| `POST /api/services/:id/atc-media/files/:fid/restore` | `POST /v1/files/:id/restore` |
| `POST /api/services/:id/atc-media/files/:fid/urls?ttl=` | `POST /v1/files/:id/urls` |
| `GET /api/services/:id/atc-media/files/:fid/bytes/:variant` | signed delivery URL, streamed |
| `POST /api/services/:id/atc-media/tickets` | `POST /v1/uploads` |
| `GET /api/services/:id/atc-media/usage` | `GET /v1/usage` |
| `PUT /api/services/:id/atc-media/files/:fid/owner` | `PUT /v1/files/:id/owner` |
| `GET /api/services/:id/atc-media/outbox/dead?limit=&cursor=` | `GET /v1/outbox/dead` |
| `POST /api/services/:id/atc-media/outbox/dead/requeue` | `POST /v1/outbox/dead/requeue` |
