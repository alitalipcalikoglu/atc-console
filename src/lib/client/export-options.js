/**
 * The output options of an export or a recurring export, as the forms edit them and as the export
 * service takes them: format (csv, ndjson, xlsx), a column selection with optional header names,
 * gzip compression (CSV and NDJSON only) and CSV delimiter and byte order mark.
 */
export class ExportOptions {
  static FORMATS = ['csv', 'ndjson', 'xlsx'];
  static DELIMITERS = [',', ';', '\t'];

  /** Whether `compress` applies: the service refuses it for xlsx. @param {string} format */
  static canCompress(format) {
    return format === 'csv' || format === 'ndjson';
  }

  /**
   * The request fields for the options. `picked` maps a ticked column to its header text ('' keeps
   * the column name); nothing ticked exports every column. Defaults are left out of a create, but an
   * update clears what is off (`null`) and always names the CSV options, because a format change
   * drops the stored ones.
   * @param {{ format: string, columns: string[], picked: Record<string, string>, compress: boolean, bom: boolean, delimiter: string }} o
   * @param {boolean} [update]
   */
  static body(o, update = false) {
    /** @type {Record<string, unknown>} */ const out = { format: o.format };
    const ticked = o.columns.filter((c) => c in o.picked);
    if (ticked.length) out.columns = ticked.map((key) => (o.picked[key].trim() ? { key, header: o.picked[key].trim() } : { key }));
    else if (update) out.columns = null;
    if (ExportOptions.canCompress(o.format) && o.compress) out.compress = 'gzip';
    else if (update) out.compress = null;
    if (o.format === 'csv') {
      if (update || o.bom || o.delimiter !== ',') out.csv = { delimiter: o.delimiter, bom: o.bom };
    }
    return out;
  }

  /** The editor state of a stored export or schedule. @param {any} x */
  static state(x) {
    return {
      format: /** @type {string} */ (x?.format ?? 'csv'),
      picked: /** @type {Record<string, string>} */ (Object.fromEntries((x?.columns ?? []).map((/** @type {any} */ c) => [c.key, c.header && c.header !== c.key ? c.header : '']))),
      compress: x?.compress === 'gzip',
      bom: x?.csv?.bom === true,
      delimiter: /** @type {string} */ (x?.csv?.delimiter ?? ','),
    };
  }

  /** Short text for a list cell: `csv · gzip`, `xlsx`. @param {any} x */
  static summary(x) {
    return [x.format, ...(x.compress ? [x.compress] : []), ...(x.columns ? [`${x.columns.length} cols`] : [])].join(' · ');
  }
}
