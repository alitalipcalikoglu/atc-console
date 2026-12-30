import { PrometheusText, ServiceClient } from './client.js';

/** Typed wrapper over the search API. */
export class SearchClient extends ServiceClient {
  /** A sync reads a whole content release and rewrites an index, which outlasts an ordinary call. */
  static SYNC_MS = 120_000;

  /**
   * @param {Record<string, string|number|undefined>} q
   * @param {readonly string[]} keys
   */
  static params(q, keys) {
    const p = new URLSearchParams();
    for (const k of keys) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return p;
  }

  /** Makes the namespace's content index hold exactly the newest published release. @param {string} namespace */
  syncContent(namespace) {
    return this.json('POST', `/v1/sync/content/${encodeURIComponent(namespace)}`, { timeoutMs: SearchClient.SYNC_MS });
  }

  listIndexes() {
    return this.json('GET', '/v1/indexes');
  }

  /** @param {string} name */
  getIndex(name) {
    return this.json('GET', `/v1/indexes/${encodeURIComponent(name)}`);
  }

  /** @param {object} body */
  createIndex(body) {
    return this.json('POST', '/v1/indexes', { body });
  }

  /** @param {string} name @param {object} patch */
  patchIndex(name, patch) {
    return this.json('PATCH', `/v1/indexes/${encodeURIComponent(name)}`, { body: patch });
  }

  /** @param {string} name */
  deleteIndex(name) {
    return this.json('DELETE', `/v1/indexes/${encodeURIComponent(name)}`);
  }

  /** Replace every synonym group (`[]` removes all). @param {string} name @param {string[][]} groups */
  setSynonyms(name, groups) {
    return this.json('PUT', `/v1/indexes/${encodeURIComponent(name)}/synonyms`, { body: { groups } });
  }

  /** Replace every stop-word (`[]` removes all). @param {string} name @param {string[]} words */
  setStopwords(name, words) {
    return this.json('PUT', `/v1/indexes/${encodeURIComponent(name)}/stopwords`, { body: { words } });
  }

  /** FTS5 optimize + trigram vacuum; blocks writes while it runs. @param {string} name */
  optimize(name) {
    return this.json('POST', `/v1/indexes/${encodeURIComponent(name)}/optimize`);
  }

  /** FTS5 integrity check: `ok` or `corrupted`. @param {string} name */
  integrity(name) {
    return this.json('GET', `/v1/indexes/${encodeURIComponent(name)}/integrity`);
  }

  /** @param {string} name */
  clearIndex(name) {
    return this.json('POST', `/v1/indexes/${encodeURIComponent(name)}/clear`);
  }

  /** @param {string} name @param {object} body */
  search(name, body) {
    return this.json('POST', `/v1/indexes/${encodeURIComponent(name)}/search`, { body });
  }

  /**
   * @param {string} name
   * @param {{ limit?: number, cursor?: string, q?: string, facets?: string, filters?: Record<string, string|string[]> }} q
   * `filters` is keyed by the full `filter.<key>` parameter name; an array repeats it.
   */
  browse(name, q) {
    const { filters = {}, ...plain } = q;
    const params = SearchClient.params(plain, ['limit', 'cursor', 'q', 'facets']);
    for (const [key, value] of Object.entries(filters)) for (const v of Array.isArray(value) ? value : [value]) params.append(key, v);
    return this.json('GET', `/v1/indexes/${encodeURIComponent(name)}/documents?${params}`);
  }

  /** @param {string} name @param {string} id */
  getDocument(name, id) {
    return this.json('GET', `/v1/indexes/${encodeURIComponent(name)}/documents/${encodeURIComponent(id)}`);
  }

  /** @param {string} name @param {object[]} documents */
  upsert(name, documents) {
    return this.json('PUT', `/v1/indexes/${encodeURIComponent(name)}/documents`, { body: { documents } });
  }

  /** @param {string} name @param {string} id */
  deleteDocument(name, id) {
    return this.json('DELETE', `/v1/indexes/${encodeURIComponent(name)}/documents/${encodeURIComponent(id)}`);
  }

  stats() {
    return this.json('GET', '/v1/stats');
  }

  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    return {
      indexes: PrometheusText.value(s, 'search_indexes'),
      documents: PrometheusText.value(s, 'search_documents_total'),
      queriesByIndex: Object.fromEntries(s.filter((x) => x.name === 'search_queries_total').map((x) => [x.labels.index, x.value])),
      dbBytes: PrometheusText.value(s, 'search_db_bytes'),
      uptimeSec: PrometheusText.value(s, 'search_process_uptime_seconds'),
    };
  }
}
