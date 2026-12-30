import { flushSync, mount, unmount } from 'svelte';
import { toasts } from '../../src/lib/client/toast.svelte.js';
import Gallery from './Gallery.svelte';

/** What `verify-components.mjs` drives: one mounted component at a time. */
class Stage {
  /** @type {any} */ #mounted;
  /** @type {any[][]} */ events = [];
  toasts = toasts;

  /** @param {string} name @param {Record<string, unknown>} initial */
  async show(name, initial) {
    if (this.#mounted) await unmount(this.#mounted);
    document.body.textContent = '';
    this.events = [];
    toasts.items = [];
    this.#mounted = mount(Gallery, { target: document.body, props: { name, initial, events: this.events } });
    flushSync();
  }

  /** @param {Record<string, unknown>} next */
  set(next) { this.#mounted.set(next); flushSync(); }

  get() { return this.#mounted.get(); }
}

Object.assign(window, { stage: new Stage() });
