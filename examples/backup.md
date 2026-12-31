# Backups from the console

**Backups** page (one per configured `atc-backup` service; the console's key there has the `admin` role): five stats (sources with the schedule; backups kept with the retention rule; stored size and whether copies go to atc-media; failing sources; stale sources), the source list and the backup history.

## Sources

Each source shows its live file name (never the full path), the newest backup with its status and age, the live file size, the backups kept and their size, and when the next scheduled backup is due. **Back up now** (admin) runs one and waits for it; a failed attempt shows its error in a toast and in the history. The button is disabled while that source is being backed up or when its file is missing.

## History

Newest first, with a status switch (All, OK, Failed; kept in the URL) and paging. A failed row shows its error. Click a row for the backup page.

## The backup page

Status, source, trigger (scheduled, manual, before restore), who created it, start time and duration, file name, size and page count, the SHA-256 (copyable), the last verification and the atc-media copy (file id or upload error).

App bar (admin, OK backups only):

- **Download**: the database file through the console, as an attachment with `X-Checksum-SHA256`. Admins only, because the file holds everything the source service stores.
- **Restore**: choose *To a file* (a plain file name in the backup service's restore folder; *Replace an existing file* asks for confirmation) or *Live database* (danger: type the source id to confirm). The backup service refuses live restores unless `ALLOW_LIVE_RESTORE=true`; stop the source service first and start it afterwards. A safety backup is taken before the live file is replaced. When the live database was too damaged for a safety backup, the backup page names the file the replaced database was set aside as in the restore folder (its `-wal` or `-journal` file lies next to it).
- ⋯: **Verify** (re-hashes the file and runs the SQLite integrity check; the result is shown on the page) and **Delete** (typed confirmation with the source id; the file and its media copy go).

## Media copy state, unauthenticated records and import

The sources table shows each source's **Media copy**: on, off, excluded (`MEDIA_COPY_EXCLUDE`) or refused (the tree holds the receiving atc-media's own storage). A notice names refused sources. History can be narrowed to or without **safety copies** and by **authentication**; a record imported without a valid signature carries an **Unauthenticated** badge and its page says that nobody vouches for the file.

**Import backup files** (⋯, admin, key without source scope) registers files that have no record, the way back after atc-backup lost its database (`POST /api/services/:id/atc-backup/import`). Without **Also take files without a valid signature** such files are skipped. With it, understand what is not proven: size and SHA-256 are compared only with the unsigned manifest beside the file, so anyone who can write to the folder could have prepared both. A signature that does not hold is always refused. The result lists what was imported and what was skipped with the reason. `409 BUSY`: an import is already running.

## Media copy, reconcile, re-encrypt and WAL (v1.41)

- **Media copy** panel on the backup page: the copy to atc-media as a badge (pending, stored, failed), attempts, the last error and when the next attempt runs. **Retry now** (admin, not while stored) runs the copy at once. The key id that encrypted the file is shown too.
- **Restore from** *Local file* or *Media copy* (offered only when the copy is stored): restore works even when the local file is gone. **Force** (live restores) overrides the owner-running check; without it a running owner answers `409 OWNER_RUNNING`, shown as a notice, not an error toast. Forced restores need their own confirmation text.
- Backups list, app bar menu: **Compare with media** (reconcile) compares the backup records with atc-media, queues missing copies again and lists orphaned files; disabled when the service has no media. The comparison deletes nothing. In the result an administrator can pick orphans and delete them: a typed confirmation with the service id, irreversible (`POST /api/services/:id/atc-backup/reconcile` with `{"deleteOrphans":[…]}`). The service keeps a file that is not named like a backup, that a record names by then or whose backup still lies unregistered in its folder, and says why. **Re-encrypt all** (danger confirm) re-encrypts every backup with the active key and reports done, skipped and failed. Both need a backup key that is not limited to one source (`403` otherwise).
- **WAL segments** panel (choose a source): the shipped segments, newest first. A source with WAL shipping off answers `409 INVALID_STATE`, shown as an empty state.

Pitfall: the key the console uses for atc-backup must have the `admin` role and no source scope, or reconcile and re-encrypt are refused.


`atc-backup.backup.create` (source, status), `atc-backup.backup.download`, `atc-backup.backup.verify` (checksumOk, integrity), `atc-backup.backup.restore` (live, target, from, forced, safetyBackupId), `atc-backup.backup.copy`, `atc-backup.copies.reconcile` (counts, including files asked for and deleted), `atc-backup.backups.import` (allowUnauthenticated, imported, unauthenticated, skipped), `atc-backup.keys.rekey`, `atc-backup.backup.delete`.
