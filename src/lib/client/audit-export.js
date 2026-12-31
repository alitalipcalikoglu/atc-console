/**
 * The browser side of the audit export: one page of events from the console's export route, saved as a
 * file, plus the cursor to continue from. The audit service sends the continuation cursor as a trailer
 * after the body and, when the request carries `limit`, also as a plain `X-Next-Cursor` header; a trailer
 * is not readable by `fetch`, so every request here sends a `limit` and reads the header.
 */
export class AuditExport {
  /** Rows per page when the operator does not choose; the service caps it at its own EXPORT_MAX_ROWS. */
  static DEFAULT_ROWS = 10_000;

  /**
   * @param {string} sid
   * @param {URLSearchParams} filters The events page's filters (from, to, receivedFrom, order, source, …).
   * @param {{ format: 'ndjson'|'csv', rows: number, cursor?: string }} o
   */
  static url(sid, filters, { format, rows, cursor }) {
    const p = new URLSearchParams(filters);
    p.delete('limit'); p.delete('cursor');
    p.set('format', format);
    p.set('limit', String(rows));
    if (cursor) p.set('cursor', cursor);
    return `/api/services/${encodeURIComponent(sid)}/atc-audit/events/export?${p}`;
  }

  /**
   * Rows in an export body: lines of NDJSON, lines after the header of CSV (the service quotes line breaks
   * inside values, which this count does not follow, so a CSV count is a lower bound only when values hold them).
   * @param {Uint8Array} bytes @param {'ndjson'|'csv'} format
   */
  static countRows(bytes, format) {
    let lines = 0;
    for (const b of bytes) if (b === 10) lines++;
    if (bytes.length && bytes[bytes.length - 1] !== 10) lines++;
    return format === 'csv' ? Math.max(0, lines - 1) : lines;
  }

  /** @param {string|null} disposition @param {string} fallback */
  static fileName(disposition, fallback) {
    const m = /filename="([^"]+)"/.exec(disposition ?? '');
    return m ? m[1].replace(/[^A-Za-z0-9._-]/g, '_') : fallback;
  }

  /**
   * @param {string} url
   * @param {'ndjson'|'csv'} format
   * @param {typeof fetch} [fetchImpl]
   * @returns {Promise<{ blob: Blob, name: string, nextCursor: string, rows: number, maxRows: number|null }>}
   */
  static async fetchPage(url, format, fetchImpl = fetch) {
    const res = await fetchImpl(url, { credentials: 'same-origin', headers: { accept: 'application/x-ndjson, text/csv' } });
    if (!res.ok) {
      const body = /** @type {any} */ (await res.json().catch(() => null));
      throw Object.assign(new Error(body?.error?.message ?? `export failed (${res.status})`), { code: body?.error?.code, status: res.status });
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return {
      blob: new Blob([bytes], { type: res.headers.get('content-type') ?? 'application/octet-stream' }),
      name: AuditExport.fileName(res.headers.get('content-disposition'), `audit.${format}`),
      nextCursor: res.headers.get('x-next-cursor') ?? '',
      rows: AuditExport.countRows(bytes, format),
      maxRows: Number(res.headers.get('x-export-max-rows')) || null,
    };
  }

  /**
   * Whether a page left events behind: it is full, and full means the asked size or the service's own
   * cap, whichever is smaller.
   * @param {{ rows: number, nextCursor: string, maxRows: number|null }} page @param {number} asked
   */
  static more(page, asked) {
    return Boolean(page.nextCursor) && page.rows >= Math.min(asked, page.maxRows ?? asked);
  }

  /** Hands a blob to the browser as a download. @param {Blob} blob @param {string} name */
  static save(blob, name) {
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }
}
