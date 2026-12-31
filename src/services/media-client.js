import { PrometheusText, ServiceClient, ServiceError } from './client.js';

/** Typed wrapper over the media API. */
export class MediaClient extends ServiceClient {
  /** A 512 MiB upload streams through the console; this bounds the whole transfer. */
  static UPLOAD_MS = 300_000;

  /** One byte range, as media serves it; multi-range and other units are not forwarded. */
  static RANGE = /^bytes=\d{0,15}-\d{0,15}$/;

  /**
   * `owner` narrows the list (the console's key is an admin key in media); `deleted: 'true'` lists the
   * trash instead; `q`, `mime`, `sha256` and `tag` are media's search filters and combine with AND.
   * `endUser` and `unassigned` (files without an end user) narrow an admin key's list and exclude each other.
   * @param {{ limit?: number, cursor?: string, owner?: string, deleted?: string, q?: string, mime?: string, sha256?: string, tag?: string, endUser?: string, unassigned?: string }} q
   */
  listFiles(q) {
    const p = new URLSearchParams();
    if (q.limit) p.set('limit', String(q.limit));
    for (const name of /** @type {const} */ (['cursor', 'owner', 'deleted', 'q', 'mime', 'sha256', 'tag', 'endUser', 'unassigned'])) if (q[name]) p.set(name, /** @type {string} */ (q[name]));
    return this.json('GET', `/v1/files?${p}`);
  }

  /** Bytes the console's own key uses, and its limits. */
  usage() {
    return this.json('GET', '/v1/usage');
  }

  /** Gives a file to another key or end user. @param {string} id @param {{ owner?: string, endUser: string|null }} body */
  assignOwner(id, body) {
    return this.json('PUT', `/v1/files/${encodeURIComponent(id)}/owner`, { body });
  }

  /** Uploads the virus scan rejected. */
  /** @param {{ cursor?: string }} [q] */
  quarantine(q = {}) {
    return this.json('GET', `/v1/quarantine${q.cursor ? `?cursor=${encodeURIComponent(q.cursor)}` : ''}`);
  }

  /** @param {string} id */
  deleteQuarantined(id) {
    return this.json('DELETE', `/v1/quarantine/${encodeURIComponent(id)}`);
  }

  /** @param {string} id */
  getFile(id) {
    return this.json('GET', `/v1/files/${encodeURIComponent(id)}`);
  }

  /**
   * Stream an upload through to media.
   * @param {NodeJS.ReadableStream|BodyInit|null} stream
   * @param {{ name?: string|null, visibility?: string, tags?: string, contentType?: string, contentLength?: string }} o
   * @param {AbortSignal} [signal]
   */
  upload(stream, o, signal) {
    const p = new URLSearchParams();
    if (o.visibility) p.set('visibility', o.visibility);
    if (o.tags) p.set('tags', o.tags);
    /** @type {Record<string, string>} */
    const headers = {};
    if (o.contentType) headers['content-type'] = o.contentType;
    if (o.contentLength) headers['content-length'] = o.contentLength;
    if (o.name) headers['x-file-name'] = encodeURIComponent(o.name);
    return this.json('PUT', `/v1/files?${p}`, { raw: /** @type {any} */ (stream), headers, timeoutMs: MediaClient.UPLOAD_MS, signal });
  }

  /** @param {string} id @param {{ name?: string, visibility?: 'public'|'private', tags?: string[] }} patch */
  patchFile(id, patch) {
    return this.json('PATCH', `/v1/files/${encodeURIComponent(id)}`, { body: patch });
  }

  /** Soft delete, or with `permanent` the immediate purge of row, tags and (unshared) bytes. @param {string} id @param {boolean} [permanent] */
  deleteFile(id, permanent = false) {
    return this.json('DELETE', `/v1/files/${encodeURIComponent(id)}${permanent ? '?permanent=true' : ''}`);
  }

  // Chunked upload sessions: the ticket in the path is the credential, so these calls carry no API key.

  /** @param {string} token */
  uploadStatus(token) {
    return this.json('GET', `/v1/uploads/${encodeURIComponent(token)}`, { auth: 'none' });
  }

  /**
   * @param {string} token @param {number} index
   * @param {NodeJS.ReadableStream|BodyInit|null} stream
   * @param {{ contentLength?: string, sha256?: string }} o
   * @param {AbortSignal} [signal]
   */
  putChunk(token, index, stream, o, signal) {
    /** @type {Record<string, string>} */
    const headers = { 'content-type': 'application/octet-stream' };
    if (o.contentLength) headers['content-length'] = o.contentLength;
    if (o.sha256) headers['x-chunk-sha256'] = o.sha256;
    return this.json('PUT', `/v1/uploads/${encodeURIComponent(token)}/chunks/${index}`, { raw: /** @type {any} */ (stream), headers, auth: 'none', timeoutMs: MediaClient.UPLOAD_MS, signal });
  }

  /** Assemble the chunks into a file; the virus scan and image pipeline run here, so the budget is the upload one. @param {string} token @param {string} [name] */
  completeUpload(token, name) {
    return this.json('POST', `/v1/uploads/${encodeURIComponent(token)}/complete${name ? `?name=${encodeURIComponent(name)}` : ''}`, { auth: 'none', timeoutMs: MediaClient.UPLOAD_MS });
  }

  /** @param {string} token */
  abortUpload(token) {
    return this.json('DELETE', `/v1/uploads/${encodeURIComponent(token)}`, { auth: 'none' });
  }

  /** @param {string} id */
  restoreFile(id) {
    return this.json('POST', `/v1/files/${encodeURIComponent(id)}/restore`);
  }

  /** @param {string} id @param {number} [ttlSec] */
  urls(id, ttlSec) {
    return this.json('POST', `/v1/files/${encodeURIComponent(id)}/urls${ttlSec ? `?ttl=${ttlSec}` : ''}`);
  }

  /** @param {object} body */
  createTicket(body) {
    return this.json('POST', '/v1/uploads', { body });
  }

  /**
   * Fetch file bytes for proxying to the browser (thumbnails, previews). Uses the internal URL
   * even when the service advertises a public one.
   * A single `bytes=` range is forwarded so the browser can seek; anything else is dropped and the
   * whole body is served. 206 and 416 are passed back as they are.
   * @param {string} id
   * @param {string} variant
   * @param {string|null} [range]
   * @returns {Promise<Response>}
   */
  async bytes(id, variant, range = null) {
    const { urls } = /** @type {{ urls: Record<string, { url: string }> }} */ (await this.urls(id, 300));
    const entry = urls[variant];
    if (!entry) throw new ServiceError(`variant "${variant}" not available`, { statusCode: 404, code: 'UNKNOWN_VARIANT', service: this.def.id });
    const u = new URL(entry.url);
    const headers = range && MediaClient.RANGE.test(range) ? { range } : undefined;
    const res = await this.request('GET', `${u.pathname}${u.search}`, { auth: 'none', relay: true, timeoutMs: 60_000, headers });
    if (!res.ok && res.status !== 416) throw new ServiceError(`${this.def.id} delivery responded ${res.status}`, { statusCode: res.status, service: this.def.id });
    return res;
  }

  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    return {
      files: PrometheusText.value(s, 'media_files'),
      blobs: PrometheusText.value(s, 'media_blobs'),
      storedBytes: PrometheusText.value(s, 'media_stored_bytes'),
      uploads: PrometheusText.value(s, 'media_uploads_total'),
      downloads: PrometheusText.value(s, 'media_downloads_total'),
      uptimeSec: PrometheusText.value(s, 'media_process_uptime_seconds'),
    };
  }
}
