/** @typedef {import('../db.js').Database} Database */
/** @typedef {{ enabled: boolean, intervalSec: number }} Polling */

/** Per-service settings admins change in the console; services.json stays read-only input. */
export class ServiceSettingsStore {
  /** @param {Database} db */
  constructor(db) {
    this.stmt = {
      all: db.prepare(`SELECT service_id, polling_enabled, polling_interval_sec FROM service_settings`),
      savePolling: db.prepare(`
        INSERT INTO service_settings (service_id, polling_enabled, polling_interval_sec, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (service_id) DO UPDATE SET polling_enabled = excluded.polling_enabled, polling_interval_sec = excluded.polling_interval_sec, updated_at = excluded.updated_at`),
    };
  }

  /** @returns {{ id: string, polling: Polling }[]} */
  polling() {
    const rows = /** @type {{ service_id: string, polling_enabled: number, polling_interval_sec: number }[]} */ (this.stmt.all.all());
    return rows.map((r) => ({ id: r.service_id, polling: { enabled: r.polling_enabled === 1, intervalSec: r.polling_interval_sec } }));
  }

  /** @param {string} id @param {Polling} polling @param {number} [now] */
  savePolling(id, { enabled, intervalSec }, now = Date.now()) {
    this.stmt.savePolling.run(id, enabled ? 1 : 0, intervalSec, now);
  }
}
