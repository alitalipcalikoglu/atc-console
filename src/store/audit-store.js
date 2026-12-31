import { AuditRedactor } from '../domain/audit-redactor.js';

/** @typedef {import('../db.js').Database} Database */
/** @typedef {import('../types.js').AuditRow} AuditRow */

/** Append-only log of who did what in the console. */
export class AuditStore {
  static COLUMNS = 'id, admin_id, admin_username, action, target, meta, ip, at';
  /** Rows read per step while filtering for a scoped account. */
  static SCAN_CHUNK = 500;

  /** @param {Database} db */
  constructor(db) {
    /** Called after every insert, e.g. to forward the entry to the audit service. @type {((e: { adminId: string|null, adminUsername: string|null, action: string, target: string|null, meta: object|null, ip: string|null }, at: number) => void)|null} */
    this.onRecord = null;
    const C = AuditStore.COLUMNS;
    this.stmt = {
      insert: db.prepare(`INSERT INTO audit (admin_id, admin_username, action, target, meta, ip, at) VALUES (?, ?, ?, ?, ?, ?, ?)`),
      list: db.prepare(`SELECT ${C} FROM audit WHERE id < ? ORDER BY id DESC LIMIT ?`),
      listByAction: db.prepare(`SELECT ${C} FROM audit WHERE id < ? AND action LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`),
      lastOf: db.prepare(`SELECT ${C} FROM audit WHERE action = ? ORDER BY id DESC LIMIT 1`),
      purge: db.prepare(`DELETE FROM audit WHERE at < ?`),
    };
  }

  /**
   * @param {{ adminId?: string|null, adminUsername?: string|null, action: string, target?: string|null, meta?: object|null, ip?: string|null }} e
   * @param {number} [now]
   */
  record({ adminId = null, adminUsername = null, action, target = null, meta: raw = null, ip = null }, now = Date.now()) {
    // The one way in: nothing is stored or forwarded unredacted.
    const meta = AuditRedactor.redact(raw);
    this.stmt.insert.run(adminId, adminUsername, action, target, meta ? JSON.stringify(meta) : null, ip, now);
    this.onRecord?.({ adminId, adminUsername, action, target, meta, ip }, now);
  }

  /**
   * @param {{ limit: number, beforeId?: number, action?: string }} q  `action` is a prefix, e.g. "atc-auth." or "login".
   * @returns {AuditRow[]}
   */
  list({ limit, beforeId = Number.MAX_SAFE_INTEGER, action }) {
    if (action) return /** @type {AuditRow[]} */ (this.stmt.listByAction.all(beforeId, `${action.replace(/[\\%_]/g, '\\$&')}%`, limit));
    return /** @type {AuditRow[]} */ (this.stmt.list.all(beforeId, limit));
  }

  /**
   * Newest-first page of the entries a predicate keeps, for an account that may only see part of the
   * log. Rows are scanned in chunks from `beforeId` downwards until `limit + 1` matches are found (the
   * extra one tells the caller there is a next page) or the log is exhausted.
   * @param {{ limit: number, beforeId?: number, action?: string }} q
   * @param {(row: AuditRow) => boolean} keep
   * @returns {AuditRow[]}
   */
  listWhere(q, keep) {
    const wanted = q.limit + 1;
    /** @type {AuditRow[]} */
    const out = [];
    let beforeId = q.beforeId ?? Number.MAX_SAFE_INTEGER;
    while (out.length < wanted) {
      const chunk = this.list({ limit: AuditStore.SCAN_CHUNK, beforeId, action: q.action });
      for (const row of chunk) if (keep(row) && out.length < wanted) out.push(row);
      if (chunk.length < AuditStore.SCAN_CHUNK) break;
      beforeId = chunk[chunk.length - 1].id;
    }
    return out;
  }

  /** The newest entry of one exact action, or null. @param {string} action @returns {AuditRow|null} */
  lastOf(action) {
    return /** @type {AuditRow|undefined} */ (this.stmt.lastOf.get(action)) ?? null;
  }

  /** @param {number} before */
  purge(before) {
    return Number(this.stmt.purge.run(before).changes);
  }
}
