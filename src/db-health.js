import { statSync } from 'node:fs';

/**
 * What an operator needs to know about the console's own SQLite file: how big it and its write-ahead
 * log are and when the log was last folded back in, plus the action that does it. The file itself is
 * backed up by atc-backup's `atc-console` source, not by the console.
 */
export class DbHealth {
  /** Audit action recorded by the checkpoint route; the newest one is the "last checkpoint". */
  static ACTION = 'console.db.checkpoint';

  /**
   * @param {{ db: import('./db.js').Database, audit: import('./store/audit-store.js').AuditStore }} deps
   */
  constructor({ db, audit }) {
    this.db = db;
    this.audit = audit;
  }

  /** @param {string} path */
  static #size(path) {
    try { return statSync(path).size; } catch { return 0; }
  }

  /**
   * @returns {{ file: string, bytes: number, walBytes: number, pageCount: number, freePages: number, lastCheckpoint: { at: number, by: string|null, busy: number, walFrames: number, checkpointedFrames: number }|null }}
   */
  report() {
    const path = this.db.path;
    const memory = path === ':memory:';
    const pages = /** @type {{ n: number }} */ (this.db.prepare('SELECT page_count AS n FROM pragma_page_count()').get());
    const free = /** @type {{ n: number }} */ (this.db.prepare('SELECT freelist_count AS n FROM pragma_freelist_count()').get());
    const last = this.audit.lastOf(DbHealth.ACTION);
    const meta = last?.meta ? /** @type {Record<string, number>} */ (JSON.parse(last.meta)) : null;
    return {
      file: memory ? ':memory:' : path.split(/[\\/]/).pop() ?? path,
      bytes: memory ? this.db.sizeBytes() : DbHealth.#size(path),
      walBytes: memory ? 0 : DbHealth.#size(`${path}-wal`),
      pageCount: Number(pages.n),
      freePages: Number(free.n),
      lastCheckpoint: last ? { at: last.at, by: last.admin_username, busy: meta?.busy ?? 0, walFrames: meta?.walFrames ?? 0, checkpointedFrames: meta?.checkpointedFrames ?? 0 } : null,
    };
  }

  /**
   * `PRAGMA wal_checkpoint(TRUNCATE)`: waits for readers, copies the log into the database and
   * truncates it. `busy` 1 means a reader kept it from finishing.
   * @returns {{ busy: number, walFrames: number, checkpointedFrames: number }}
   */
  checkpoint() {
    const r = /** @type {{ busy: number, log: number, checkpointed: number }} */ (this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get());
    return { busy: Number(r.busy), walFrames: Number(r.log), checkpointedFrames: Number(r.checkpointed) };
  }
}
