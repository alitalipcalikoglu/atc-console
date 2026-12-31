/**
 * One cursor-paged list. It owns the rows, the cursor and the filter they were read with, so the next
 * page always continues the list on screen: not the filter still being typed, and never a list that
 * has been replaced meanwhile. An answer that was overtaken by a newer load is dropped. Loading the
 * same filter again (auto-refresh, a reload after an action) reads as many pages as are on screen, so
 * what "Load more" added stays where it was.
 * @template [Q=string]  the filter as the service takes it
 */
export class Paged {
  /** @type {() => Q} */ #query;
  /** @type {(query: Q, cursor: string|null) => Promise<any>} */ #fetch;
  /** @type {Q} */ #asked = /** @type {Q} */ (undefined);
  #seq = 0;
  /** The filter of the rows on screen, as text; `null` while there are none. @type {string|null} */
  #shown = null;
  /** How many pages the rows on screen came in. */
  #pages = 1;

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

  /**
   * The current filter from the top: its first page, or every page on screen when the filter is the one
   * already shown. A failure is kept in `error`; the old rows stay.
   */
  async load() {
    // Read before anything is awaited, so that an `$effect` calling this still tracks the filter.
    const query = this.#query();
    const seq = ++this.#seq;
    const key = Paged.#key(query);
    this.loading = true;
    this.error = null;
    const wanted = key === this.#shown ? this.#pages : 1;
    this.more = false;
    try {
      let page = await this.#fetch(query, null);
      const first = page;
      const items = [...page.items];
      let pages = 1;
      while (seq === this.#seq && pages < wanted && page.nextCursor) {
        page = await this.#fetch(query, page.nextCursor);
        items.push(...page.items);
        pages++;
      }
      if (seq === this.#seq) {
        this.#asked = query;
        this.#shown = key;
        this.#pages = pages;
        this.#take(items, page.nextCursor);
        this.data = first;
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
      this.#pages++;
    } catch (error) {
      if (seq === this.#seq) throw error;
    } finally {
      if (seq === this.#seq) this.more = false;
    }
  }

  /** Back to nothing loaded, for another source or filter whose rows must not show meanwhile. */
  reset() {
    this.#seq++;
    this.#shown = null;
    this.#pages = 1;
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
   * Whatever is still on the way is dropped. With more pages on screen they are all read again instead,
   * so a reload of the detail does not take them away.
   * @param {any[]} items @param {string|null|undefined} cursor
   */
  seed(items, cursor) {
    const query = this.#query();
    const key = Paged.#key(query);
    if (key === this.#shown && this.#pages > 1) { void this.load(); return; }
    this.#seq++;
    this.#asked = query;
    this.#shown = key;
    this.#pages = 1;
    this.loading = false;
    this.more = false;
    this.error = null;
    this.#take(items, cursor);
  }

  /** @param {unknown} query */
  static #key(query) {
    return JSON.stringify(query) ?? '';
  }

  /** @param {any[]} items @param {string|null|undefined} cursor */
  #take(items, cursor) {
    this.items = items;
    this.cursor = cursor ?? null;
    this.loaded = true;
  }
}
