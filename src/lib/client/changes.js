/**
 * What an edit changed. An edit sends only that, so a field nobody touched is neither checked again by
 * the service nor put back over a change somebody else made. A form compares what it would send now
 * with what it would have sent when it was opened, both in its own shape.
 */
export class Changes {
  /** Equal as data: the order of object keys does not matter, the order of list items does. @param {unknown} a @param {unknown} b @returns {boolean} */
  static same(a, b) {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const x = /** @type {Record<string, unknown>} */ (a);
    const y = /** @type {Record<string, unknown>} */ (b);
    const keys = Object.keys(x).filter((k) => x[k] !== undefined);
    return keys.length === Object.keys(y).filter((k) => y[k] !== undefined).length && keys.every((k) => Changes.same(x[k], y[k]));
  }

  /**
   * The fields of `after` that differ from `before`; one that is gone is left out.
   * @param {Record<string, unknown>} after @param {Record<string, unknown>} before
   * @returns {Record<string, unknown>}
   */
  static of(after, before) {
    return Object.fromEntries(Object.entries(after).filter(([k, v]) => v !== undefined && !Changes.same(v, before[k])));
  }

  /**
   * Brings a draft up to date with a record that was read again. A field the person has not touched
   * takes the new value; a touched one keeps what was typed, and is named in `conflicts` when the
   * record's value changed underneath it, so the difference is shown before it is saved over.
   * @param {Record<string, unknown>} draft  what is in the editor
   * @param {Record<string, unknown>} base  what the draft was made from
   * @param {Record<string, unknown>} next  the record as it is now
   * @param {string[]} [conflicts]  from the previous call
   */
  static merge(draft, base, next, conflicts = []) {
    /** @type {Record<string, unknown>} */ const merged = {};
    /** @type {string[]} */ const still = [];
    for (const [k, value] of Object.entries(next)) {
      const untouched = !(k in draft) || Changes.same(draft[k], base[k]) || Changes.same(draft[k], value);
      merged[k] = untouched ? value : draft[k];
      if (!untouched && (conflicts.includes(k) || !Changes.same(base[k], value))) still.push(k);
    }
    return { draft: merged, base: next, conflicts: still };
  }
}
