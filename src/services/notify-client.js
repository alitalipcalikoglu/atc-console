import { PrometheusText, ServiceClient } from './client.js';

/** Typed wrapper over the notify API. */
export class NotifyClient extends ServiceClient {
  /** @param {{ status?: string, template?: string, to?: string, from?: string, to_date?: string, limit?: number, cursor?: string }} q  Filters combine with AND, as notify applies them. */
  listMessages(q) {
    const p = new URLSearchParams();
    for (const name of /** @type {const} */ (['status', 'template', 'to', 'from', 'to_date'])) if (q[name]) p.set(name, /** @type {string} */ (q[name]));
    if (q.limit) p.set('limit', String(q.limit));
    if (q.cursor) p.set('cursor', q.cursor);
    return this.json('GET', `/v1/messages?${p}`);
  }

  /** @param {string} id */
  getMessage(id) {
    return this.json('GET', `/v1/messages/${encodeURIComponent(id)}`);
  }

  /** @param {string} id */
  retry(id) {
    return this.json('POST', `/v1/messages/${encodeURIComponent(id)}/retry`);
  }

  /** Re-queue failed messages in bulk; notify answers `{ retried, stoppedByQuota }`. @param {{ status: 'failed', template?: string, since?: string, limit?: number }} body */
  retryMany(body) {
    return this.json('POST', '/v1/messages/retry', { body });
  }

  /** A `scheduled` or `queued` message is cancelled; anything further along answers `409 NOT_CANCELLABLE`. @param {string} id */
  cancel(id) {
    return this.json('POST', `/v1/messages/${encodeURIComponent(id)}/cancel`);
  }

  templates() {
    return this.json('GET', '/v1/templates');
  }

  /** @param {string} name */
  getTemplate(name) {
    return this.json('GET', `/v1/templates/${encodeURIComponent(name)}`);
  }

  /** @param {object} body */
  createTemplate(body) {
    return this.json('POST', '/v1/templates', { body });
  }

  /** @param {string} name @param {object} patch */
  updateTemplate(name, patch) {
    return this.json('PATCH', `/v1/templates/${encodeURIComponent(name)}`, { body: patch });
  }

  /** @param {string} name */
  deleteTemplate(name) {
    return this.json('DELETE', `/v1/templates/${encodeURIComponent(name)}`);
  }

  /** @param {object} body */
  send(body) {
    return this.json('POST', '/v1/messages', { body });
  }

  /** @param {{ q?: string, limit?: number, cursor?: string }} q */
  listSuppressions(q) {
    const p = new URLSearchParams();
    if (q.q) p.set('q', q.q);
    if (q.limit) p.set('limit', String(q.limit));
    if (q.cursor) p.set('cursor', q.cursor);
    return this.json('GET', `/v1/suppressions?${p}`);
  }

  /** @param {{ email: string, reason?: string, note?: string }} body */
  addSuppression(body) {
    return this.json('POST', '/v1/suppressions', { body });
  }

  /** @param {string} email */
  removeSuppression(email) {
    return this.json('DELETE', `/v1/suppressions/${encodeURIComponent(email)}`);
  }

  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    return {
      queued: PrometheusText.value(s, 'notify_messages', { status: 'queued' }),
      processing: PrometheusText.value(s, 'notify_messages', { status: 'processing' }),
      sent: PrometheusText.value(s, 'notify_messages', { status: 'sent' }),
      failed: PrometheusText.value(s, 'notify_messages', { status: 'failed' }),
      oldestQueuedAgeSec: PrometheusText.value(s, 'notify_oldest_queued_age_seconds'),
      uptimeSec: PrometheusText.value(s, 'notify_process_uptime_seconds'),
    };
  }
}
