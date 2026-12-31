/**
 * A download relayed to the browser may take as long as it needs while bytes keep arriving, so a
 * total timeout does not fit it: `ms` bounds the wait for the response headers, then every single
 * wait for the next chunk. The time a slow browser takes to accept a chunk is not counted.
 */
export class RelayedResponse {
  /**
   * @param {typeof fetch} fetchImpl
   * @param {string|URL} url
   * @param {RequestInit} init Its `signal`, when given, ends the headers wait and the body alike.
   * @param {number} ms
   * @returns {Promise<Response>} Rejects, like `fetch`, with a `TimeoutError` when no headers arrive in time.
   */
  static async fetch(fetchImpl, url, init, ms) {
    const abort = new AbortController();
    const signal = init.signal ? AbortSignal.any([init.signal, abort.signal]) : abort.signal;
    const timer = setTimeout(() => abort.abort(RelayedResponse.#timedOut()), ms);
    let res;
    try {
      res = await fetchImpl(url, { ...init, signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.body) return res;
    return new Response(RelayedResponse.#body(res.body.getReader(), abort, ms), { status: res.status, statusText: res.statusText, headers: res.headers });
  }

  static #timedOut() {
    return new DOMException('the service stopped answering', 'TimeoutError');
  }

  /**
   * @param {ReadableStreamDefaultReader<Uint8Array>} reader
   * @param {AbortController} abort
   * @param {number} ms
   */
  static #body(reader, abort, ms) {
    /** @type {NodeJS.Timeout|undefined} */
    let timer;
    return new ReadableStream({
      async pull(controller) {
        // Aborting the fetch rejects the pending read, so the timer alone ends a stalled body.
        timer = setTimeout(() => abort.abort(RelayedResponse.#timedOut()), ms);
        try {
          const { done, value } = await reader.read();
          if (done) controller.close();
          else controller.enqueue(value);
        } finally {
          clearTimeout(timer);
        }
      },
      // The browser went away: release the upstream connection.
      async cancel() {
        clearTimeout(timer);
        abort.abort();
        await reader.cancel().catch(() => {});
      },
    }, { highWaterMark: 0 });
  }
}
