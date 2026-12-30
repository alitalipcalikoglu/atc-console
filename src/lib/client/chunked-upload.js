import { api } from './api.js';

/**
 * Uploads one large file through media's chunked session: a ticket with `totalBytes`, the chunks in
 * parallel through the console's proxy routes (a failed chunk is re-sent; media replaces the earlier
 * copy), then `complete`. When `complete` names chunks that are missing or damaged, only those are
 * sent again. A full storage (507) stops the upload at once. On any failure the session is aborted so
 * its chunks do not wait for expiry. Below `THRESHOLD` the plain `PUT` is cheaper; the uploader decides.
 */
export class ChunkedUpload {
  /** Files above this size go through a session; equals media's default MAX_CHUNK_BYTES, so smaller files are one request anyway. */
  static THRESHOLD = 8 * 1024 * 1024;
  static CONCURRENCY = 3;
  static RETRIES = 2;
  /** `complete` names at most this many missing chunks in one answer. */
  static MISSING_PER_ANSWER = 100;

  /** @param {string} base  `/services/<sid>/atc-media` */
  constructor(base) {
    this.base = base;
  }

  /**
   * Whether a failure means the storage (the volume or the quota) takes nothing more.
   * @param {unknown} error
   */
  static isFull(error) {
    return /** @type {{ status?: number }} */ (error)?.status === 507;
  }

  /**
   * The chunk indexes an `UPLOAD_INCOMPLETE` answer asks for.
   * @param {unknown} error @param {number} chunkCount
   * @returns {number[]} Empty for any other failure.
   */
  static missing(error, chunkCount) {
    const e = /** @type {{ status?: number, details?: { missing?: unknown } }} */ (error);
    const list = e?.status === 409 && Array.isArray(e.details?.missing) ? e.details.missing : [];
    return list.filter((i) => Number.isInteger(i) && i >= 0 && i < chunkCount);
  }

  /**
   * @param {File} file
   * @param {{ visibility: string, name: string, tags?: string[] }} o
   * @param {(fraction: number) => void} onProgress
   * @returns {Promise<{ file: any }>}
   */
  async run(file, o, onProgress) {
    const ticket = /** @type {{ token: string, chunked: { chunkSize: number, chunkCount: number }|null }} */ (await api.post(`${this.base}/tickets`, { totalBytes: file.size, visibility: o.visibility, name: o.name, ...(o.tags?.length ? { tags: o.tags } : {}) }));
    if (!ticket.chunked) throw new Error('media did not open a chunked session');
    const { token, chunked: { chunkSize, chunkCount } } = ticket;
    const sent = new Array(chunkCount).fill(0);
    const report = () => onProgress(sent.reduce((a, b) => a + b, 0) / file.size);
    /** @param {number} index */
    const chunk = async (index) => {
      const blob = file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize));
      for (let attempt = 0; ; attempt++) {
        try {
          await api.upload(`${this.base}/uploads/${token}/chunks/${index}`, blob, (f) => { sent[index] = f * blob.size; report(); });
          sent[index] = blob.size; report();
          return;
        } catch (error) {
          // A 4xx is a plan or ticket problem and a 507 a full storage: neither changes on retry. A network drop or another 5xx might.
          const status = /** @type {{ status?: number }} */ (error).status ?? 0;
          if (attempt >= ChunkedUpload.RETRIES || (status >= 400 && status < 500) || ChunkedUpload.isFull(error)) throw error;
        }
      }
    };
    /** Sends the named chunks in parallel; after the first failure no further one is started. @param {number[]} indexes */
    const send = async (indexes) => {
      let next = 0;
      /** @type {{ error: unknown }|null} */ let failed = null;
      const worker = async () => {
        while (!failed && next < indexes.length) {
          try { await chunk(indexes[next++]); } catch (error) { failed ??= { error }; }
        }
      };
      await Promise.all(Array.from({ length: Math.min(ChunkedUpload.CONCURRENCY, indexes.length) }, worker));
      if (failed) throw /** @type {{ error: unknown }} */ (failed).error;
    };
    try {
      await send(Array.from({ length: chunkCount }, (_, i) => i));
      const rounds = Math.ceil(chunkCount / ChunkedUpload.MISSING_PER_ANSWER) + ChunkedUpload.RETRIES;
      for (let round = 1; ; round++) {
        try {
          return /** @type {{ file: any }} */ (await api.post(`${this.base}/uploads/${token}/complete?name=${encodeURIComponent(o.name)}`));
        } catch (error) {
          const missing = ChunkedUpload.missing(error, chunkCount);
          if (!missing.length || round > rounds) throw error;
          for (const index of missing) sent[index] = 0;
          report();
          await send(missing);
        }
      }
    } catch (error) {
      await api.delete(`${this.base}/uploads/${token}`).catch(() => {});
      throw error;
    }
  }
}
