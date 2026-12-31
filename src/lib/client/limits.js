import { NumberField } from './number-field.js';

/**
 * Editing helpers for ratelimit limit lists: a limit is `{ window: seconds, limit: units }`, the
 * editor works with `{ n, unit, limit }` rows where the window is `n × unit`.
 * @typedef {{ window: number, limit: number }} Limit
 * @typedef {'s'|'m'|'h'|'d'} Unit
 * @typedef {{ n: number|null, unit: Unit, limit: number|null }} LimitRow
 */
export class LimitRows {
  /** @type {Record<Unit, number>} */
  static UNIT_SEC = { s: 1, m: 60, h: 3600, d: 86400 };
  /** @type {Unit[]} */
  static UNITS = ['s', 'm', 'h', 'd'];

  /** Largest unit that divides the window evenly. @param {number} sec */
  static split(sec) {
    for (const u of [...LimitRows.UNITS].reverse()) if (sec % LimitRows.UNIT_SEC[u] === 0) return { n: sec / LimitRows.UNIT_SEC[u], unit: u };
    return { n: sec, unit: /** @type {Unit} */ ('s') };
  }

  /** @param {Limit[]} limits @returns {LimitRow[]} */
  static fromLimits(limits) {
    return limits.map((l) => ({ ...LimitRows.split(l.window), limit: l.limit }));
  }

  /** @param {LimitRow[]} rows @returns {Limit[]} */
  static toLimits(rows) {
    return rows.map((r) => ({ window: Number(r.n) * LimitRows.UNIT_SEC[r.unit], limit: Number(r.limit) })).sort((a, b) => a.window - b.window);
  }

  /** A row whose length or limit is empty or out of range; an empty limit is not 0. @param {LimitRow} r */
  static badRow(r) {
    return !NumberField.valid(r.n, { min: 1 }) || !NumberField.valid(r.limit, { min: 0 });
  }

  /** Rows are complete, integers in range, windows distinct. @param {LimitRow[]} rows @param {number} maxWindowSec */
  static valid(rows, maxWindowSec = 2_592_000) {
    if (!rows.length) return false;
    const seen = new Set();
    for (const r of rows) {
      if (LimitRows.badRow(r)) return false;
      const w = Number(r.n) * LimitRows.UNIT_SEC[r.unit];
      if (w > maxWindowSec || seen.has(w)) return false;
      seen.add(w);
    }
    return true;
  }

  /** Whether an override body refuses requests outright: a limit or a capacity of 0. @param {{ capacity?: number, limits?: Limit[] }} body */
  static blocks(body) {
    return body.capacity === 0 || Boolean(body.limits?.some((l) => l.limit === 0));
  }

  /** New empty row. @returns {LimitRow} */
  static blank() {
    return { n: 1, unit: 'm', limit: 100 };
  }
}
