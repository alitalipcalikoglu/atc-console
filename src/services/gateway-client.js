import { ServiceClient } from './client.js';

/** Typed wrapper over the gateway's probes and metrics. */
export class GatewayClient extends ServiceClient {
  /** `gateway_upstream_breaker_state` values. */
  static BREAKER_STATES = ['closed', 'half-open', 'open'];

  /**
   * Per-route request counts, error counts and latency from the Prometheus endpoint.
   * Breakers are the persisted per-upstream states (the gateway restores them from `DATA_DIR/breakers.json` after a restart or reload).
   * @returns {Promise<{ routes: Record<string, { requests: Record<string, number>, upstreamErrors: number, p50Ms: number|null, p95Ms: number|null, bytesIn: number, bytesOut: number, inflight: number, wsOpen: number, wsTotal: number, retries: Record<string, number>, retryBudgetExhausted: number }>, breakers: { route: string, upstream: string, state: string, failures: number, transitions: number }[], rejected: Record<string, number>, uptimeSec: number|null }|null>}
   */
  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    /** @type {Record<string, any>} */
    const routes = {};
    const route = (/** @type {string} */ id) => (routes[id] ??= { requests: {}, upstreamErrors: 0, buckets: [], count: 0, bytesIn: 0, bytesOut: 0, inflight: 0, wsOpen: 0, wsTotal: 0, retries: {}, retryBudgetExhausted: 0 });
    /** @type {Map<string, { route: string, upstream: string, state: string, failures: number, transitions: number }>} */
    const breakers = new Map();
    const breaker = (/** @type {Record<string, string>} */ l) => { const key = `${l.route}\0${l.upstream}`; let b = breakers.get(key); if (!b) { b = { route: l.route, upstream: l.upstream, state: 'closed', failures: 0, transitions: 0 }; breakers.set(key, b); } return b; };
    /** @type {Record<string, number>} */
    const rejected = {};
    let uptimeSec = null;
    for (const x of s) {
      switch (x.name) {
        case 'gateway_requests_total': route(x.labels.route).requests[x.labels.status] = x.value; break;
        case 'gateway_upstream_errors_total': route(x.labels.route).upstreamErrors = x.value; break;
        case 'gateway_request_duration_ms_bucket': route(x.labels.route).buckets.push({ le: x.labels.le === '+Inf' ? Infinity : Number(x.labels.le), n: x.value }); break;
        case 'gateway_request_duration_ms_count': route(x.labels.route).count = x.value; break;
        case 'gateway_bytes_total': route(x.labels.route)[x.labels.direction === 'in' ? 'bytesIn' : 'bytesOut'] = x.value; break;
        case 'gateway_route_inflight': route(x.labels.route).inflight = x.value; break;
        case 'gateway_ws_connections': route(x.labels.route).wsOpen = x.value; break;
        case 'gateway_ws_connections_total': route(x.labels.route).wsTotal = x.value; break;
        case 'gateway_retries_total': route(x.labels.route).retries[x.labels.reason] = x.value; break;
        case 'gateway_retry_budget_exhausted_total': route(x.labels.route).retryBudgetExhausted = x.value; break;
        case 'gateway_upstream_breaker_state': breaker(x.labels).state = GatewayClient.BREAKER_STATES[x.value] ?? 'closed'; break;
        case 'gateway_upstream_breaker_failures': breaker(x.labels).failures = x.value; break;
        case 'gateway_breaker_transitions_total': breaker(x.labels).transitions += x.value; break;
        case 'gateway_rejected_total': rejected[x.labels.reason] = x.value; break;
        case 'gateway_process_uptime_seconds': uptimeSec = x.value; break;
        default: break;
      }
    }
    for (const r of Object.values(routes)) {
      r.p50Ms = GatewayClient.#quantile(r.buckets, r.count, 0.5);
      r.p95Ms = GatewayClient.#quantile(r.buckets, r.count, 0.95);
      delete r.buckets;
      delete r.count;
    }
    return { routes, breakers: [...breakers.values()].sort((a, b) => a.route.localeCompare(b.route) || a.upstream.localeCompare(b.upstream)), rejected, uptimeSec };
  }

  /**
   * Upper bound of the histogram bucket holding the quantile.
   * @param {{ le: number, n: number }[]} buckets
   * @param {number} count
   * @param {number} q
   */
  static #quantile(buckets, count, q) {
    if (!count) return null;
    const sorted = [...buckets].sort((a, b) => a.le - b.le);
    const target = count * q;
    for (const b of sorted) if (b.n >= target) return b.le === Infinity ? sorted[sorted.length - 2]?.le ?? null : b.le;
    return null;
  }
}
