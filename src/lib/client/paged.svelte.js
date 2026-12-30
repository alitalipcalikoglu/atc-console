/**
 * One cursor-paged list. It owns the rows, the cursor and the filter they were read with, so the next
 * page always continues the list on screen: not the filter still being typed, and never a list that
 * has been replaced meanwhile. An answer that was overtaken by a newer load is dropped.
 * @template [Q=string]  the filter as the service takes it
 */
export class Paged {
  /** @type {() => Q} */ #query;
  /** @type {(query: Q, cursor: string|null) => Promise<any>} */ #fetch;
  /** @type {Q} */ #asked = /** @type {Q} */ (undefined);
  #seq = 0;

  /**
   * @param {() => Q} query  reads the filter as it is now (inside an `$effect` it is tracked)
   * @param {(query: Q, cursor: string|null) => Promise<any>} fetch  one page: `{ items, nextCursor }`
   */
  constructor(query, fetch) {
    this.#query = query;
    this.#fetch = fetch;
    /** @type {any[]} */
    this.items = $state([]);
    /** @type {string|null} */
    this.cursor = $state(null);
    /** The whole first page, for what it carries besides the rows (totals, counts). @type {any} */
    this.data = $state(null);
    /** @type {unknown} */
    this.error = $state(null);
    this.loading = $state(false);
    this.loaded = $state(false);
    this.more = $state(false);
  }

  /** The first page of the current filter. A failure is kept in `error`; the old rows stay. */
  async load() {
    const seq = ++this.#seq;
    const query = this.#query();
    this.loading = true;
    this.more = false;
    this.error = null;
    try {
      const page = await this.#fetch(query, null);
      if (seq === this.#seq) {
        this.#asked = query;
        this.#take(page.items, page.nextCursor);
        this.data = page;
      }
    } catch (error) {
      if (seq === this.#seq) this.error = error;
    } finally {
      if (seq === this.#seq) this.loading = false;
    }
    return this;
  }

  /** Appends the next page of the list on screen. A failure is thrown to the caller, which reports it. */
  async loadMore() {
    if (!this.cursor || this.more || this.loading) return;
    const seq = this.#seq;
    this.more = true;
    try {
      const page = await this.#fetch(this.#asked, this.cursor);
      if (seq !== this.#seq) return;
      this.items = [...this.items, ...page.items];
      this.cursor = page.nextCursor ?? null;
    } catch (error) {
      if (seq === this.#seq) throw error;
    } finally {
      if (seq === this.#seq) this.more = false;
    }
  }

  /** Back to nothing loaded, for another source or filter whose rows must not show meanwhile. */
  reset() {
    this.#seq++;
    this.items = [];
    this.cursor = null;
    this.data = null;
    this.error = null;
    this.loading = false;
    this.loaded = false;
    this.more = false;
  }

  /**
   * Takes a first page that came with another answer (a detail that embeds its newest entries).
   * Whatever is still on the way is dropped.
   * @param {any[]} items @param {string|null|undefined} cursor
   */
  seed(items, cursor) {
    this.#seq++;
    this.#asked = this.#query();
    this.loading = false;
    this.more = false;
    this.error = null;
    this.#take(items, cursor);
  }

  /** @param {any[]} items @param {string|null|undefined} cursor */
  #take(items, cursor) {
    this.items = items;
    this.cursor = cursor ?? null;
    this.loaded = true;
  }
}
