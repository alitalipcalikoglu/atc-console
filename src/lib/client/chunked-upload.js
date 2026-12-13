import { api } from './api.js';

/**
 * Uploads one large file through media's chunked session: a ticket with `totalBytes`, the chunks in
 * parallel through the console's proxy routes (a failed chunk is re-sent; media replaces the earlier
 * copy), then `complete`. On any failure the session is aborted so its chunks do not wait for expiry.
 * Below `THRESHOLD` the plain `PUT` is cheaper; the uploader decides.
 */
export class ChunkedUpload {
  /** Files above this size go through a session; equals media's default MAX_CHUNK_BYTES, so smaller files are one request anyway. */
  static THRESHOLD = 8 * 1024 * 1024;
  static CONCURRENCY = 3;
  static RETRIES = 2;

  /** @param {string} base  `/services/<sid>/atc-media` */
  constructor(base) {
    this.base = base;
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
    let next = 0;
    const worker = async () => {
      while (next < chunkCount) {
        const index = next++;
        const blob = file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize));
        for (let attempt = 0; ; attempt++) {
          try {
            await api.upload(`${this.base}/uploads/${token}/chunks/${index}`, blob, (f) => { sent[index] = f * blob.size; report(); });
            sent[index] = blob.size; report();
            break;
          } catch (error) {
            // A 4xx is a plan or ticket problem and will not change on retry; a network drop or 5xx might.
            const status = /** @type {{ status?: number }} */ (error).status ?? 0;
            if (attempt >= ChunkedUpload.RETRIES || (status >= 400 && status < 500)) throw error;
          }
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(ChunkedUpload.CONCURRENCY, chunkCount) }, worker));
      return /** @type {{ file: any }} */ (await api.post(`${this.base}/uploads/${token}/complete?name=${encodeURIComponent(o.name)}`));
    } catch (error) {
      await api.delete(`${this.base}/uploads/${token}`).catch(() => {});
      throw error;
    }
  }
}
