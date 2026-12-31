import { Changes } from './changes.js';

/** The fields of one environment that are edited and saved together. @typedef {{ value: unknown, offValue: unknown, percentage: number|null, rules: any[], variations: any[] }} EnvFields */

/**
 * The unsaved edits of a flag, one draft per environment, each beside the stored fields it was made
 * from. Reading the flag again moves untouched fields along and keeps touched ones; a touched field
 * whose stored value moved is reported as a conflict until the draft is saved or discarded.
 */
export class EnvDrafts {
  constructor() {
    /** @type {Record<string, EnvFields>} */
    this.drafts = $state({});
    /** @type {Record<string, Record<string, unknown>>} */
    this.bases = $state.raw({});
    /** @type {Record<string, string[]>} */
    this.moved = $state.raw({});
  }

  /** @param {any} stored an environment as the service returns it @returns {EnvFields} */
  static fields(stored) {
    return structuredClone({ value: stored.value, offValue: stored.offValue, percentage: stored.percentage, rules: stored.rules, variations: stored.variations ?? [] });
  }

  /** The flag's environments as read now. The caller keeps this out of an effect's tracking. @param {Record<string, any>} environments */
  read(environments) {
    const drafts = $state.snapshot(this.drafts);
    const bases = { ...this.bases };
    const moved = { ...this.moved };
    for (const [env, stored] of Object.entries(environments)) {
      const next = EnvDrafts.fields($state.snapshot(stored));
      const merged = Changes.merge(drafts[env] ?? {}, bases[env] ?? {}, next, moved[env]);
      drafts[env] = /** @type {EnvFields} */ (structuredClone(merged.draft));
      bases[env] = next;
      moved[env] = merged.conflicts;
    }
    this.drafts = drafts;
    this.bases = bases;
    this.moved = moved;
  }

  /** @param {string} env */
  at(env) {
    return this.drafts[env];
  }

  /** The fields that were edited. @param {string} env */
  changes(env) {
    return this.drafts[env] ? Changes.of($state.snapshot(this.drafts[env]), this.bases[env]) : {};
  }

  /** @param {string} env */
  dirty(env) {
    return Object.keys(this.changes(env)).length > 0;
  }

  /** @param {string} env */
  conflicts(env) {
    return this.moved[env] ?? [];
  }

  /** Whether an edited field has a newer stored value than the one the draft was made from. @param {string} env @param {any} stored */
  overtaken(env, stored) {
    const next = EnvDrafts.fields(stored);
    return Object.keys(this.changes(env)).some((k) => !Changes.same(this.bases[env][k], /** @type {any} */ (next)[k]) && !Changes.same(/** @type {any} */ (this.drafts[env])[k], /** @type {any} */ (next)[k]));
  }

  /** What was just stored is no longer an edit. @param {string} env @param {Record<string, unknown>} patch */
  saved(env, patch) {
    this.bases = { ...this.bases, [env]: { ...this.bases[env], ...structuredClone(patch) } };
    this.moved = { ...this.moved, [env]: [] };
  }

  /** @param {string} env */
  discard(env) {
    this.drafts[env] = /** @type {EnvFields} */ (structuredClone(this.bases[env]));
    this.moved = { ...this.moved, [env]: [] };
  }
}
