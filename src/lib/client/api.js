/** Error thrown by {@link Api} for non-2xx responses; mirrors the server's `{ error }` shape. */
export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {{ code?: string, message?: string, details?: any, service?: string }} body
   */
  constructor(status, body) {
    super(body.message ?? `request failed (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code ?? 'REQUEST_ERROR';
    this.details = body.details;
    this.service = body.service;
  }
}

/**
 * Thin fetch wrapper for the console's own API: same-origin cookies, CSRF header on writes,
 * JSON in/out, typed errors. A 401 carrying one of the console's own session codes triggers
 * `onUnauthenticated`; any other 401 (a service relaying its own) is just an error.
 */
export class Api {
  /** Error codes that mean the console session itself is gone or incomplete. */
  static SESSION_CODES = new Set(['UNAUTHENTICATED', 'TOTP_REQUIRED']);

  /** @param {{ onUnauthenticated?: (code: string) => void }} [o] */
  constructor({ onUnauthenticated } = {}) {
    this.onUnauthenticated = onUnauthenticated;
  }

  /**
   * A `.` or `..` segment (encoded or not) is resolved away by every URL parser, so the request would
   * reach the parent resource: deleting the document `..` would delete its index. Refused before it is sent.
   * @param {string} path
   */
  static assertAddressable(path) {
    if (path.split('?')[0].split('/').some((segment) => /^(\.|%2e){1,2}$/i.test(segment))) {
      throw new ApiError(400, { code: 'UNADDRESSABLE_ID', message: 'an id of . or .. cannot be addressed in a URL' });
    }
  }

  /**
   * @template T
   * @param {string} method
   * @param {string} path
   * @param {{ body?: unknown, raw?: BodyInit, headers?: Record<string, string>, signal?: AbortSignal, quiet401?: boolean }} [o]
   * @returns {Promise<T>}
   */
  async call(method, path, o = {}) {
    /** @type {Record<string, string>} */
    const headers = { accept: 'application/json', ...(o.headers ?? {}) };
    if (method !== 'GET' && method !== 'HEAD') headers['x-console-request'] = '1';
    let body = o.raw;
    if (o.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(o.body);
    }
    Api.assertAddressable(path);
    const res = await fetch(`/api${path}`, { method, headers, body, credentials: 'same-origin', signal: o.signal });
    if (res.status === 204) return /** @type {T} */ (null);
    const text = await res.text();
    /** @type {any} */
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      const err = new ApiError(res.status, data?.error ?? {});
      if (res.status === 401 && !o.quiet401) this.#unauthenticated(err);
      throw err;
    }
    return data;
  }

  /** @param {ApiError} err */
  #unauthenticated(err) {
    if (Api.SESSION_CODES.has(err.code) && this.onUnauthenticated) this.onUnauthenticated(err.code);
  }

  /** @template T @param {string} path @param {{ signal?: AbortSignal, quiet401?: boolean }} [o] @returns {Promise<T>} */
  get(path, o) { return this.call('GET', path, o); }
  /** @template T @param {string} path @param {unknown} [body] @returns {Promise<T>} */
  post(path, body) { return this.call('POST', path, { body }); }
  /** @template T @param {string} path @param {unknown} body @returns {Promise<T>} */
  patch(path, body) { return this.call('PATCH', path, { body }); }
  /** @template T @param {string} path @param {unknown} body @returns {Promise<T>} */
  put(path, body) { return this.call('PUT', path, { body }); }
  /** @template T @param {string} path @returns {Promise<T>} */
  delete(path) { return this.call('DELETE', path); }

  /**
   * POST JSON and save the binary answer as a file (relayed PDFs). Errors are parsed like
   * {@link call}, so callers see codes and details (validation paths) as usual.
   * @param {string} path
   * @param {unknown} body
   * @param {string} filename
   */
  async download(path, body, filename) {
    const res = await fetch(`/api${path}`, { method: 'POST', headers: { accept: 'application/pdf, application/json', 'content-type': 'application/json', 'x-console-request': '1' }, body: JSON.stringify(body), credentials: 'same-origin' });
    if (!res.ok) {
      let data;
      try { data = await res.json(); } catch { data = null; }
      const err = new ApiError(res.status, data?.error ?? {});
      if (res.status === 401) this.#unauthenticated(err);
      throw err;
    }
    const url = URL.createObjectURL(await res.blob());
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  }

  /**
   * Upload with progress (XHR, because fetch has no upload progress yet).
   * @param {string} path
   * @param {Blob} file
   * @param {(fraction: number) => void} onProgress
   * @returns {Promise<any>}
   */
  upload(path, file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', `/api${path}`);
      xhr.setRequestHeader('x-console-request', '1');
      xhr.setRequestHeader('content-type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      xhr.onerror = () => reject(new ApiError(0, { code: 'NETWORK', message: 'network error' }));
      xhr.onload = () => {
        let data;
        try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch { data = null; }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new ApiError(xhr.status, data?.error ?? {}));
      };
      xhr.send(file);
    });
  }
}

export const api = new Api();
