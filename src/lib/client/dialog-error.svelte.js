import { toasts as queue } from './toast.svelte.js';

/**
 * Where a refused save is shown. A dialog that is given this shows the failure itself and stays open
 * with what was typed; with no such dialog on screen (a button on the page, or a dialog closed while
 * the request ran) the failure is a toast. So a save handler reports every failure here and closes its
 * dialog only after a success: closing on failure would take the message and the typed input with it.
 */
export class DialogError {
  /** How many open dialogs show this failure. */
  #watchers = 0;
  /** @type {{ error: (error: unknown) => unknown }} */
  #toasts;

  /** @param {{ error: (error: unknown) => unknown }} [toasts] */
  constructor(toasts = queue) {
    this.#toasts = toasts;
    /** @type {unknown} */
    this.error = $state.raw(null);
  }

  /**
   * A dialog that shows the failure calls this while it is open; the returned function ends that, and
   * with the last one the failure is forgotten.
   */
  watch() {
    this.#watchers++;
    this.error = null;
    let watching = true;
    return () => {
      if (!watching) return;
      watching = false;
      if (--this.#watchers === 0) this.error = null;
    };
  }

  /** Puts a failure where the person is looking. @param {unknown} error */
  show(error) {
    if (this.#watchers) this.error = error;
    else this.#toasts.error(error);
  }

  /** Before another attempt. */
  clear() {
    this.error = null;
  }
}
