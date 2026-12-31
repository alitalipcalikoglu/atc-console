import { PrometheusText, ServiceClient } from './client.js';

/** Typed wrapper over the audit service (read role: the console never writes events there). */
export class AuditClient extends ServiceClient {
  static EXPORT_TIMEOUT_MS = 600_000;

  /** Query parameters forwarded verbatim to the audit service's filters. */
  static FILTERS = /** @type {const} */ (['source', 'action', 'actionPrefix', 'outcome', 'actorType', 'actorId', 'targetType', 'targetId', 'ip', 'requestId', 'from', 'to', 'receivedFrom', 'receivedTo', 'order']);

  /**
   * @param {Record<string, string|number|undefined>} q
   * @param {readonly string[]} keys
   */
  static params(q, keys) {
    const p = new URLSearchParams();
    for (const k of keys) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return p;
  }

  /** @param {Record<string, string|number|undefined>} q */
  listEvents(q) {
    const p = AuditClient.params(q, [...AuditClient.FILTERS, 'limit', 'cursor']);
    return this.json('GET', `/v1/events?${p}`);
  }

  /** @param {string} id */
  getEvent(id) {
    return this.json('GET', `/v1/events/${encodeURIComponent(id)}`);
  }

  /** @param {number} [hours] */
  stats(hours) {
    return this.json('GET', `/v1/stats${hours ? `?hours=${hours}` : ''}`);
  }

  /** @param {Record<string, string|number|undefined>} q */
  holds(q) { return this.json('GET', `/v1/holds?${AuditClient.params(q, ['limit', 'cursor'])}`); }
  /** @param {{ source?: string, from: string, to: string, reason: string }} body */
  createHold(body) { return this.json('POST', '/v1/holds', { body }); }
  /** @param {string} id */
  deleteHold(id) { return this.json('DELETE', `/v1/holds/${encodeURIComponent(id)}`); }
  /** Signed chain anchors, newest first. @param {Record<string, string|number|undefined>} q */
  anchors(q) { return this.json('GET', `/v1/chain/anchors?${AuditClient.params(q, ['limit', 'cursor'])}`); }

  chainHead() {
    return this.json('GET', '/v1/chain/head');
  }

  /** @param {{ fromSeq?: number, toSeq?: number }} q */
  verify(q) {
    const p = AuditClient.params(q, ['fromSeq', 'toSeq']);
    return this.json('GET', `/v1/chain/verify?${p}`, { timeoutMs: 120_000 });
  }

  /** Accepts the event verification stops at; needs the console's audit key to be `admin`. @param {{ seq: number, reason: string }} body */
  acknowledge(body) {
    return this.json('POST', '/v1/chain/acknowledgements', { body });
  }

  /**
   * Streaming export; the caller pipes the response body through. With `limit` the continuation cursor
   * comes back as a plain `X-Next-Cursor` header (a trailer is not readable by `fetch`).
   * @param {Record<string, string|undefined>} q
   * @param {'ndjson'|'csv'} format
   */
  export(q, format) {
    const p = AuditClient.params(q, [...AuditClient.FILTERS, 'limit', 'cursor']);
    p.set('format', format);
    return this.request('GET', `/v1/events/export?${p}`, { relay: true, timeoutMs: AuditClient.EXPORT_TIMEOUT_MS });
  }

  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    return {
      total: PrometheusText.value(s, 'audit_events_total'),
      lastHour: PrometheusText.value(s, 'audit_events_received_last_hour'),
      headSeq: PrometheusText.value(s, 'audit_chain_head_seq'),
      oldestAgeSec: PrometheusText.value(s, 'audit_oldest_event_age_seconds'),
      dbBytes: PrometheusText.value(s, 'audit_db_bytes'),
      uptimeSec: PrometheusText.value(s, 'audit_process_uptime_seconds'),
      bySource: Object.fromEntries(s.filter((x) => x.name === 'audit_events_by_source').map((x) => [x.labels.source, x.value])),
    };
  }
}
