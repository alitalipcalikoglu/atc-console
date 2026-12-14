import { ServiceClient } from './client.js';

/** Typed wrapper over the status API. The console's key has the status service's `admin` role. */
export class StatusClient extends ServiceClient {
  /** A monitor check runs up to its 60 s timeout on the service. */
  static CHECK_MS = 70_000;

  /** @param {string} s */
  static seg(s) { return encodeURIComponent(s); }

  /** @param {Record<string, string|number|undefined>} q @param {readonly string[]} keys */
  static params(q, keys) {
    const p = new URLSearchParams();
    for (const k of keys) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return p;
  }

  /**
   * A monitor as the browser sees it: the alert webhook URL may carry a token, so it never leaves the console.
   * `alerts.webhookSet` says whether one is configured.
   * @param {any} m
   */
  static redact(m) {
    if (!m?.alerts) return m;
    const { webhookUrl, ...rest } = m.alerts;
    return { ...m, alerts: { ...rest, webhookSet: Boolean(webhookUrl) } };
  }

  async monitors() {
    const r = /** @type {any} */ (await this.json('GET', '/v1/monitors'));
    return { ...r, items: r.items.map(StatusClient.redact) };
  }
  /** @param {string} id */
  async monitor(id) {
    const r = /** @type {any} */ (await this.json('GET', `/v1/monitors/${StatusClient.seg(id)}`));
    return { ...r, monitor: StatusClient.redact(r.monitor) };
  }
  /**
   * `alerts.keepWebhook` keeps the monitor's current webhook URL (the service replaces the whole route, and the
   * browser never learns the URL); an explicit `webhookUrl` replaces it, `null` removes it.
   * @param {string} id @param {Record<string, any>} body
   */
  async putMonitor(id, body) {
    let sent = body;
    if (body.alerts && typeof body.alerts === 'object') {
      const { keepWebhook, ...alerts } = body.alerts;
      if (keepWebhook && alerts.webhookUrl === undefined) {
        const current = /** @type {any} */ (await this.json('GET', `/v1/monitors/${StatusClient.seg(id)}`));
        if (current.monitor.alerts?.webhookUrl) alerts.webhookUrl = current.monitor.alerts.webhookUrl;
      }
      sent = { ...body, alerts };
    }
    const r = /** @type {any} */ (await this.json('PUT', `/v1/monitors/${StatusClient.seg(id)}`, { body: sent }));
    return r?.monitor ? { ...r, monitor: StatusClient.redact(r.monitor) } : r;
  }
  /** @param {string} id */
  deleteMonitor(id) { return this.json('DELETE', `/v1/monitors/${StatusClient.seg(id)}`); }
  /** A check runs up to its 60 s timeout. @param {string} id */
  check(id) { return this.json('POST', `/v1/monitors/${StatusClient.seg(id)}/check`, { timeoutMs: StatusClient.CHECK_MS }); }
  /** @param {string} id @param {Record<string, string|number|undefined>} q */
  checks(id, q) { return this.json('GET', `/v1/monitors/${StatusClient.seg(id)}/checks?${StatusClient.params(q, ['limit', 'cursor'])}`); }
  /** @param {Record<string, string|number|undefined>} q */
  incidents(q) { return this.json('GET', `/v1/incidents?${StatusClient.params(q, ['monitor', 'state', 'limit', 'cursor'])}`); }
  /** @param {Record<string, string|number|undefined>} q */
  alerts(q) { return this.json('GET', `/v1/alerts?${StatusClient.params(q, ['state', 'limit', 'cursor'])}`); }
  /** @param {string} id */
  ackAlert(id) { return this.json('POST', `/v1/alerts/${StatusClient.seg(id)}/ack`); }
  /** @param {string} id @param {{ status: string, message: string }} body */
  postIncidentUpdate(id, body) { return this.json('POST', `/v1/incidents/${StatusClient.seg(id)}/updates`, { body }); }
  /** One page of windows: `{ items, nextCursor }`. @param {Record<string, string|number|undefined>} [q] */
  maintenance(q = {}) { return this.json('GET', `/v1/maintenance?${StatusClient.params(q, ['state', 'limit', 'cursor'])}`); }
  /** @param {string} id @param {object} body */
  updateMaintenance(id, body) { return this.json('PATCH', `/v1/maintenance/${StatusClient.seg(id)}`, { body }); }
  /** Public text, shown once the incident is resolved. @param {string} id @param {string|null} postmortem */
  setPostmortem(id, postmortem) { return this.json('PATCH', `/v1/incidents/${StatusClient.seg(id)}`, { body: { postmortem } }); }
  /** @param {object} body */
  createMaintenance(body) { return this.json('POST', '/v1/maintenance', { body }); }
  /** @param {string} id */
  deleteMaintenance(id) { return this.json('DELETE', `/v1/maintenance/${StatusClient.seg(id)}`); }
  /** @param {{ limit?: string, cursor?: string }} [q] */
  subscribers(q = {}) { return this.json('GET', `/v1/subscribers?${StatusClient.params(q, ['limit', 'cursor'])}`); }
  /** @param {string} id */
  deleteSubscriber(id) { return this.json('DELETE', `/v1/subscribers/${StatusClient.seg(id)}`); }
  stats() { return this.json('GET', '/v1/stats'); }

  /** Overview card facts, from `/v1/stats`. */
  async summary() {
    const s = /** @type {any} */ (await this.stats());
    return { monitors: s.monitors, up: s.up, down: s.down, degraded: s.degraded, openIncidents: s.openIncidents, openAlerts: s.openAlerts ?? 0 };
  }
}
