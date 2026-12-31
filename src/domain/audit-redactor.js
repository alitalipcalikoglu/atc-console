/**
 * Takes secrets out of an audit entry's meta before it is stored or forwarded. `AuditStore.record`
 * runs every entry through it, so a route may hand over a request body as it came. Masked: any text
 * or object under a key that names a credential. A `headers` map keeps its names only, a `target`
 * (a scheduler job's request) loses its `body`, and an `auth` object keeps its `type`.
 */
export class AuditRedactor {
  /** What a masked value reads as; `null` stays `null`, so a removal still shows. */
  static MASK = '[set]';
  static SECRET_KEY = /(secret|password|passphrase|token|authorization|cookie|credential|api[-_]?key|private[-_]?key|signing[-_]?key)s?$/i;

  /** @param {unknown} value @param {string} [key] the key `value` sits under @returns {any} */
  static redact(value, key = '') {
    if (Array.isArray(value)) return value.map((v) => AuditRedactor.redact(v, key));
    if (!value || typeof value !== 'object') return value;
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (key === 'target' && k === 'body') continue;
      const object = Boolean(v) && typeof v === 'object' && !Array.isArray(v);
      if (k === 'headers' && object) out[k] = Object.keys(/** @type {object} */ (v));
      else if (k === 'auth' && object) out[k] = { type: /** @type {{ type?: unknown }} */ (v).type };
      else if (AuditRedactor.SECRET_KEY.test(k) && ((typeof v === 'string' && v !== '') || object || Array.isArray(v))) out[k] = AuditRedactor.MASK;
      else out[k] = AuditRedactor.redact(v, k);
    }
    return out;
  }
}
