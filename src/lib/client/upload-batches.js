/** Splits a list upload into requests that stay under both the record count and the body cap. */
export class UploadBatches {
  static #encoder = new TextEncoder();

  /** @param {unknown} value @returns {number} Bytes of the value as the JSON request carries it. */
  static bytes(value) {
    return UploadBatches.#encoder.encode(JSON.stringify(value)).length;
  }

  /**
   * @template T
   * @param {T[]} items
   * @param {{ key: string, maxItems: number, maxBytes: number }} o `key`: the body is `{ [key]: batch }`.
   * @returns {{ batches: T[][], oversized: null } | { batches: null, oversized: T }} `oversized` is the
   *   first record that does not fit a request on its own; nothing should be sent then.
   */
  static split(items, { key, maxItems, maxBytes }) {
    const empty = UploadBatches.bytes({ [key]: [] });
    /** @type {T[][]} */
    const batches = [];
    /** @type {T[]} */
    let batch = [];
    let size = empty;
    for (const item of items) {
      const length = UploadBatches.bytes(item);
      if (empty + length > maxBytes) return { batches: null, oversized: item };
      // One more byte for the comma between two records.
      if (batch.length && (batch.length === maxItems || size + 1 + length > maxBytes)) {
        batches.push(batch);
        batch = [];
        size = empty;
      }
      size += (batch.length ? 1 : 0) + length;
      batch.push(item);
    }
    if (batch.length) batches.push(batch);
    return { batches, oversized: null };
  }
}
