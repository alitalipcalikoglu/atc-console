import { Changes } from './changes.js';

/** The editable fields of a content key: its description, one text per locale and who each is assigned to. */
export class KeyFields {
  /** @param {string} [description] @param {Record<string, string>} [values] @param {Record<string, string>} [assignees] */
  constructor(description = '', values = {}, assignees = {}) {
    this.description = description;
    this.values = values;
    this.assignees = assignees;
  }

  /** The fields of a stored key (or of none) in a namespace. @param {any} entry @param {any} ns */
  static of(entry, ns) {
    const locales = /** @type {any[]} */ (ns?.locales ?? []).map((l) => l.locale);
    return new KeyFields(
      entry?.description ?? '',
      Object.fromEntries(locales.map((l) => [l, entry?.values?.[l] ?? ''])),
      Object.fromEntries(locales.map((l) => [l, entry?.review?.[l]?.assignee ?? ''])),
    );
  }

  /** One level of names, for merging: `@description`, the locale, `by:<locale>` (neither prefix is a locale). */
  flat() {
    return {
      '@description': this.description,
      ...this.values,
      ...Object.fromEntries(Object.entries(this.assignees).map(([l, a]) => [`by:${l}`, a])),
    };
  }

  /** @param {Record<string, unknown>} flat */
  static from(flat) {
    /** @type {Record<string, string>} */ const values = {};
    /** @type {Record<string, string>} */ const assignees = {};
    let description = '';
    for (const [name, value] of Object.entries(flat)) {
      const text = String(value ?? '');
      if (name === '@description') description = text;
      else if (name.startsWith('by:')) assignees[name.slice(3)] = text;
      else values[name] = text;
    }
    return new KeyFields(description, values, assignees);
  }

  /**
   * Whether these stored fields changed, since `madeFrom` was read, in one that `body` is about to replace.
   * @param {KeyFields} madeFrom @param {{ description?: string, values?: Record<string, string|null> }} body
   */
  overtook(madeFrom, body) {
    if (body.description !== undefined && !Changes.same(this.description, madeFrom.description)) return true;
    return Object.keys(body.values ?? {}).some((l) => (this.values[l] ?? '') !== (madeFrom.values[l] ?? ''));
  }
}
