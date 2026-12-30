/**
 * The open overlays (dialogs, the nav drawer, menus), oldest first. Only the newest one answers the
 * keyboard, so Escape closes one thing at a time and a focus trap never fights the one above it. One
 * window listener serves them all. While a modal one is open the page behind does not scroll.
 * @typedef {{ keydown: (event: KeyboardEvent) => void, modal: boolean }} Layer
 * @typedef {{ window: Pick<Window, 'addEventListener'|'removeEventListener'>, body: { style: { overflow: string } } }} Env
 */
export class Layers {
  /** @type {Layer[]} */ #stack = [];
  /** @type {() => Env} */ #env;
  #overflow = '';
  #opened = 0;
  /** @param {KeyboardEvent} event */
  #onkey = (event) => { this.#stack.at(-1)?.keydown(event); };

  /** @param {() => Env} env  read when a layer opens: there is no window during the build */
  constructor(env) {
    this.#env = env;
  }

  /** Whether a modal layer is open: page-wide shortcuts stay quiet then. */
  get modal() {
    return this.#stack.some((layer) => layer.modal);
  }

  /**
   * @param {{ keydown: (event: KeyboardEvent) => void, modal?: boolean }} options
   * @returns {{ order: number, close: () => boolean }} `order` grows with every layer opened on top of
   *   another; `close` says whether the layer was the top one, so only then does its opener get focus back.
   */
  open({ keydown, modal = false }) {
    const env = this.#env();
    if (!this.#stack.length) { this.#opened = 0; env.window.addEventListener('keydown', /** @type {EventListener} */ (this.#onkey)); }
    if (modal && !this.modal) { this.#overflow = env.body.style.overflow; env.body.style.overflow = 'hidden'; }
    const layer = { keydown, modal };
    this.#stack.push(layer);
    return {
      order: ++this.#opened,
      close: () => {
        const at = this.#stack.indexOf(layer);
        if (at < 0) return false;
        const top = at === this.#stack.length - 1;
        this.#stack.splice(at, 1);
        if (modal && !this.modal) env.body.style.overflow = this.#overflow;
        if (!this.#stack.length) env.window.removeEventListener('keydown', /** @type {EventListener} */ (this.#onkey));
        return top;
      },
    };
  }
}

export const layers = new Layers(() => ({ window, body: document.body }));
