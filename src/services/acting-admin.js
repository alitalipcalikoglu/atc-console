import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * The signed-in admin a console API request runs for, available to downstream clients for the
 * whole async lifetime of that request (`X-Actor`, and the console role a service that verifies
 * the actor may ask to have signed as well). Set only by the route wrappers after the session is
 * resolved; never read for any authorization decision of the console itself.
 */
export class ActingAdmin {
  // One store per process even when the bundler places this module in several chunks (route code
  // and the composition root can end up with separate copies), so it is keyed on globalThis.
  /** @type {AsyncLocalStorage<{ username: string, role: import('../types.js').Role }>} */
  static #store = /** @type {any} */ (globalThis)[Symbol.for('atc-console.acting-admin')] ??= new AsyncLocalStorage();

  /**
   * @template T
   * @param {{ username: string, role: import('../types.js').Role }} admin
   * @param {() => T} fn
   * @returns {T}
   */
  static run(admin, fn) {
    return ActingAdmin.#store.run(admin, fn);
  }

  /** The acting admin's username. @returns {string|undefined} */
  static get() {
    return ActingAdmin.#store.getStore()?.username;
  }

  /** The acting admin's console role (`admin` | `viewer`). @returns {import('../types.js').Role|undefined} */
  static role() {
    return ActingAdmin.#store.getStore()?.role;
  }
}
