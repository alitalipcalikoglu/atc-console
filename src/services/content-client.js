import { ServiceClient } from './client.js';

/** Typed wrapper over the content API. */
export class ContentClient extends ServiceClient {
  /**
   * @param {Record<string, string|number|undefined>} q
   * @param {readonly string[]} keys
   */
  static params(q, keys) {
    const p = new URLSearchParams();
    for (const k of keys) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return p;
  }

  /** @param {string} s */
  static seg(s) {
    return encodeURIComponent(s);
  }

  stats() {
    return this.json('GET', '/v1/stats');
  }

  /** One page ordered by name (the service defaults to 200). @param {Record<string, string|number|undefined>} [q] */
  namespaces(q = {}) {
    return this.json('GET', `/v1/namespaces?${ContentClient.params(q, ['limit', 'cursor'])}`);
  }

  /** @param {object} body */
  createNamespace(body) {
    return this.json('POST', '/v1/namespaces', { body });
  }

  /** @param {string} ns */
  namespace(ns) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}`);
  }

  /** @param {string} ns @param {object} patch */
  patchNamespace(ns, patch) {
    return this.json('PATCH', `/v1/namespaces/${ContentClient.seg(ns)}`, { body: patch });
  }

  /** @param {string} ns */
  deleteNamespace(ns) {
    return this.json('DELETE', `/v1/namespaces/${ContentClient.seg(ns)}`);
  }

  /** @param {string} ns @param {string} locale @param {{ fallback?: string|null }} body */
  setLocale(ns, locale, body) {
    return this.json('PUT', `/v1/namespaces/${ContentClient.seg(ns)}/locales/${ContentClient.seg(locale)}`, { body });
  }

  /** @param {string} ns @param {string} locale */
  deleteLocale(ns, locale) {
    return this.json('DELETE', `/v1/namespaces/${ContentClient.seg(ns)}/locales/${ContentClient.seg(locale)}`);
  }

  /** @param {string} ns @param {Record<string, string|number|undefined>} q */
  keys(ns, q) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/keys?${ContentClient.params(q, ['q', 'missing', 'review', 'reviewLocale', 'limit', 'cursor'])}`);
  }

  /** Approve or reject draft values. @param {string} ns @param {object} body */
  review(ns, body) {
    return this.json('POST', `/v1/namespaces/${ContentClient.seg(ns)}/review`, { body });
  }

  /** @param {string} ns @param {string} key */
  key(ns, key) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}`);
  }

  /** @param {string} ns @param {string} key @param {object} body */
  putKey(ns, key, body) {
    return this.json('PUT', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}`, { body });
  }

  /** @param {string} ns @param {string} key */
  deleteKey(ns, key) {
    return this.json('DELETE', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}`);
  }

  /** `dryRun` runs the import and rolls it back. @param {string} ns @param {{ locale: string, strings: object, mode?: 'merge'|'replace' }} body @param {boolean} [dryRun] */
  importLocale(ns, body, dryRun = false) {
    return this.json('POST', `/v1/namespaces/${ContentClient.seg(ns)}/import${dryRun ? '?dryRun=true' : ''}`, { body });
  }

  /** @param {string} ns @param {string} key @param {Record<string, string|number|undefined>} q */
  history(ns, key, q) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}/history?${ContentClient.params(q, ['locale', 'limit', 'cursor'])}`);
  }

  /** @param {string} ns @param {string} key @param {Record<string, string|number|undefined>} q */
  comments(ns, key, q) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}/comments?${ContentClient.params(q, ['limit', 'cursor'])}`);
  }

  /** @param {string} ns @param {string} key @param {{ text: string, mediaId?: string }} body */
  addComment(ns, key, body) {
    return this.json('POST', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}/comments`, { body });
  }

  /** @param {string} ns @param {string} key @param {string} id */
  deleteComment(ns, key, id) {
    return this.json('DELETE', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}/comments/${ContentClient.seg(id)}`);
  }

  /** Machine translation of the default value into `target` (503 MT_UNAVAILABLE without a hook). `status` 201 = added. @param {string} ns @param {string} key @param {{ target: string, overwrite?: boolean }} body */
  translate(ns, key, body) {
    return this.jsonWithStatus('POST', `/v1/namespaces/${ContentClient.seg(ns)}/keys/${ContentClient.seg(key)}/mt`, { body });
  }

  /** @param {string} ns @param {string} id `<key>:<locale>` @param {{ assignee: string|null }} body */
  assignReview(ns, id, body) {
    return this.json('PATCH', `/v1/namespaces/${ContentClient.seg(ns)}/reviews/${ContentClient.seg(id)}`, { body });
  }

  /** @param {Record<string, string|number|undefined>} q */
  reviews(q) {
    return this.json('GET', `/v1/reviews?${ContentClient.params(q, ['assignee', 'state', 'namespace', 'limit', 'cursor'])}`);
  }

  /** @param {string} ns @param {number|string} a @param {number|string} b */
  diff(ns, a, b) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/releases/${a}/diff/${b}`);
  }

  /** Translation memory suggestions. @param {Record<string, string|number|undefined>} q */
  memory(q) {
    return this.json('GET', `/v1/tm?${ContentClient.params(q, ['q', 'source', 'target', 'limit'])}`);
  }

  /** @param {string} ns @param {string} locale @param {Record<string, string|undefined>} q */
  exportLocale(ns, locale, q) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/export/${ContentClient.seg(locale)}?${ContentClient.params(q, ['source', 'format'])}`);
  }

  /** @param {string} ns @param {{ note?: string }} body */
  publish(ns, body) {
    return this.json('POST', `/v1/namespaces/${ContentClient.seg(ns)}/publish`, { body });
  }

  /** @param {string} ns @param {{ release: number, note?: string, restoreDraft?: boolean }} body */
  rollback(ns, body) {
    return this.json('POST', `/v1/namespaces/${ContentClient.seg(ns)}/rollback`, { body });
  }

  /** @param {string} ns @param {Record<string, string|number|undefined>} q */
  releases(ns, q) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/releases?${ContentClient.params(q, ['limit', 'cursor'])}`);
  }

  /** @param {string} ns @param {number} number */
  release(ns, number) {
    return this.json('GET', `/v1/namespaces/${ContentClient.seg(ns)}/releases/${number}`);
  }

  /** Overview card facts, from `/v1/stats` (one call, no metrics parsing needed). */
  async summary() {
    const s = /** @type {any} */ (await this.stats());
    return { namespaces: s.namespaces, keys: s.keys, locales: s.locales, missing: s.missing, mismatched: s.mismatched, lastPublish: s.lastPublish ? `${s.lastPublish.namespace} #${s.lastPublish.release}` : null };
  }
}
