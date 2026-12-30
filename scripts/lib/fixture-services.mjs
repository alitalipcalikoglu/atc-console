/**
 * Stand-ins for every service the console talks to, so each page can be opened with data in a real
 * browser. The bodies under `fixtures/<type>.json` were sampled from the services' OpenAPI documents,
 * one per `GET` path; {@link FixtureServices.OVERRIDES} holds what a page needs beyond the shape.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Wait } from './browser-harness.mjs';

export class FixtureServices {
  static TYPES = ['atc-notify', 'atc-auth', 'atc-media', 'atc-gateway', 'atc-audit', 'atc-shortlink', 'atc-flags', 'atc-scheduler', 'atc-webhook-out', 'atc-search', 'atc-ratelimit', 'atc-geo', 'atc-content', 'atc-export', 'atc-render', 'atc-queue', 'atc-backup', 'atc-status', 'atc-payments'];

  static AT = '2026-06-15T10:30:00.000Z';

  /** @type {Record<string, Record<string, unknown>>} by type, then `/v1/...` pattern */
  static OVERRIDES = {
    // Uptime is keyed by period, which the document declares as a free-form object.
    'atc-status': { '/v1/monitors/{id}': { ...FixtureServices.#sampled('atc-status')['/v1/monitors/{id}'], uptime: { '24h': { uptime: 99.9, avgMs: 12 }, '7d': { uptime: 99.5 }, '30d': { uptime: 98.7 } } } },
  };

  /** The reads a service takes as `POST`: by type, then path. @type {Record<string, Record<string, unknown>>} */
  static QUERIES = {
    'atc-search': { '/v1/indexes/{name}/search': { items: [], nextCursor: null, total: 0, facets: {} } },
  };

  static OPENAPI = JSON.stringify({ openapi: '3.1.0', info: { title: 'Fixture API', version: '1.0.0' }, paths: { '/v1/fixture': { get: { operationId: 'getFixture', responses: { 200: { description: 'Fixture response' } } } } } });

  static METRICS = [
    'gateway_requests_total{route="shop",status="200"} 1200', 'gateway_requests_total{route="shop",status="502"} 3', 'gateway_upstream_errors_total{route="shop"} 3',
    'gateway_request_duration_ms_bucket{route="shop",le="50"} 900', 'gateway_request_duration_ms_bucket{route="shop",le="250"} 1203', 'gateway_request_duration_ms_bucket{route="shop",le="+Inf"} 1203', 'gateway_request_duration_ms_count{route="shop"} 1203',
    'gateway_bytes_total{route="shop",direction="in"} 5200000', 'gateway_bytes_total{route="shop",direction="out"} 91000000', 'gateway_route_inflight{route="shop"} 4', 'gateway_retries_total{route="shop",reason="error"} 7',
    'gateway_upstream_breaker_state{route="shop",upstream="http://10.0.0.12:3000"} 2', 'gateway_upstream_breaker_failures{route="shop",upstream="http://10.0.0.12:3000"} 5', 'gateway_breaker_transitions_total{route="shop",upstream="http://10.0.0.12:3000"} 2',
    'gateway_rejected_total{reason="rate_limited"} 12', 'gateway_process_uptime_seconds 86400', '',
  ].join('\n');

  constructor() {
    /** @type {Map<string, string>} */ this.urls = new Map();
    /** @type {import('node:http').Server[]} */ this.servers = [];
    /** Requests no fixture answered. @type {string[]} */ this.misses = [];
  }

  async listen() {
    for (const type of FixtureServices.TYPES) {
      const bodies = { ...FixtureServices.#sampled(type), ...FixtureServices.OVERRIDES[type] };
      // A path with literal segments wins over one with a parameter in the same place.
      const compile = (/** @type {Record<string, unknown>} */ entries, /** @type {string} */ method) => Object.entries(entries)
        .sort(([a], [b]) => a.split('{').length - b.split('{').length)
        .map(([path, body]) => ({ method, pattern: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}$`), body }));
      const routes = [...compile(bodies, 'GET'), ...compile(FixtureServices.QUERIES[type] ?? {}, 'POST')];
      const server = createServer((request, response) => {
        const { pathname } = new URL(String(request.url), 'http://fixture');
        const send = (/** @type {number} */ status, /** @type {string} */ text, contentType = 'application/json') => { response.writeHead(status, { 'content-type': contentType }); response.end(text); };
        request.resume();
        if (pathname === '/openapi.yaml') return send(200, FixtureServices.OPENAPI, 'application/yaml');
        if (pathname.endsWith('/qr')) return send(200, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="1" height="1"/><rect x="1" y="1" width="1" height="1"/></svg>', 'image/svg+xml');
        if (pathname === '/metrics') return send(200, FixtureServices.METRICS, 'text/plain');
        if (pathname === '/health') return send(200, '{"status":"ok"}');
        if (pathname === '/ready') return send(200, '{"status":"ready","upstreams":{"shop":"1/2"}}');
        const route = routes.find((r) => r.method === request.method && r.pattern.test(pathname));
        if (route) return send(200, JSON.stringify(route.body));
        this.misses.push(`${type} ${request.method} ${pathname}`);
        return send(404, '{"error":{"code":"NOT_FOUND","message":"no fixture"}}');
      });
      const port = await Wait.freePort();
      await new Promise((done) => server.listen(port, '127.0.0.1', () => done(null)));
      this.servers.push(server);
      this.urls.set(type, `http://127.0.0.1:${port}`);
    }
  }

  /** @param {string} type @returns {Record<string, unknown>} */
  static #sampled(type) {
    return JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${type}.json`, import.meta.url)), 'utf8'));
  }

  /** The entries of `services.json`. */
  services() {
    return FixtureServices.TYPES.map((type) => ({
      id: type, type, label: `${type.slice(4, 5).toUpperCase()}${type.slice(5)}`, url: this.urls.get(type),
      ...(type === 'atc-gateway' ? { metricsTokenEnv: 'M7_SERVICE_KEY' } : { apiKeyEnv: 'M7_SERVICE_KEY' }),
    }));
  }

  async close() {
    await Promise.all(this.servers.map((server) => { server.closeAllConnections(); return new Promise((done) => server.close(() => done(null))); }));
  }
}
