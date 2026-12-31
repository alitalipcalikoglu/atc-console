import { RequestContext } from '@atc-web/atc-service-core/request-context';
import { ActorToken } from '@atc-web/atc-service-core/actor';
import { ResponseBody, ResponseTooLargeError } from '@atc-web/atc-service-core/http';
import { ActingAdmin } from './acting-admin.js';
import { RelayedResponse } from './relayed-response.js';

/** @typedef {import('../types.js').ServiceDef} ServiceDef */

/** Error from a downstream service, carrying its HTTP status and error code when available. */
export class ServiceError extends Error {
  /**
   * @param {string} message
   * @param {{ statusCode: number, code?: string, details?: unknown, service?: string }} info
   */
  constructor(message, info) {
    super(message);
    this.name = 'ServiceError';
    this.statusCode = info.statusCode;
    this.code = info.code ?? (info.statusCode >= 500 ? 'UPSTREAM_ERROR' : 'UPSTREAM_REJECTED');
    this.details = info.details;
    this.service = info.service;
  }
}

/** Parsed Prometheus text exposition. */
export class PrometheusText {
  /**
   * @param {string} text
   * @returns {{ name: string, labels: Record<string, string>, value: number }[]}
   */
  static parse(text) {
    /** @type {{ name: string, labels: Record<string, string>, value: number }[]} */
    const out = [];
    for (const line of text.split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const m = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{([^}]*)\})?\s+(-?[0-9.eE+-]+|NaN|\+Inf|-Inf)/.exec(line);
      if (!m) continue;
      /** @type {Record<string, string>} */
      const labels = {};
      if (m[3]) for (const kv of m[3].match(/[a-zA-Z_][a-zA-Z0-9_]*="(?:[^"\\]|\\.)*"/g) ?? []) {
        const i = kv.indexOf('=');
        labels[kv.slice(0, i)] = kv.slice(i + 2, -1).replace(/\\"/g, '"');
      }
      out.push({ name: m[1], labels, value: m[4] === '+Inf' ? Infinity : m[4] === '-Inf' ? -Infinity : Number(m[4]) });
    }
    return out;
  }

  /**
   * First sample matching name and labels, or fallback.
   * @param {ReturnType<typeof PrometheusText.parse>} samples
   * @param {string} name
   * @param {Record<string, string>} [labels]
   */
  static value(samples, name, labels = {}) {
    const s = samples.find((x) => x.name === name && Object.entries(labels).every(([k, v]) => x.labels[k] === v));
    return s ? s.value : null;
  }
}

/**
 * Base HTTP client for one service instance: bearer auth, timeouts, JSON handling, error mapping.
 */
export class ServiceClient {
  /** Limit of an answer that is read into memory; files are relayed as streams instead. */
  static MAX_BYTES = 64 * 1024 * 1024;
  /** Kept of an error answer: validation errors list every problem. */
  static MAX_ERROR_BYTES = 1024 * 1024;

  /**
   * @param {ServiceDef} def
   * @param {{ timeoutMs: number, fetch?: typeof fetch }} o
   */
  constructor(def, { timeoutMs, fetch: fetchImpl = fetch }) {
    this.def = def;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  get id() {
    return this.def.id;
  }

  /**
   * `X-Actor` and `X-Actor-Signature` for a service the console acts for people on (flags, content,
   * export, render): the signed-in admin and their console role, signed with that service's own key
   * and bound to it, so it can attribute the request and tell a viewer from an admin. Reads are
   * signed too: a download is attributed to the person as well.
   * @returns {Record<string, string>} Empty for a service without `actorSigningKeyEnv` and outside a request.
   */
  #actorHeaders() {
    const actor = ActingAdmin.get();
    if (!actor || !this.def.actorSigningKey) return {};
    return ActorToken.headers(this.def.actorSigningKey, { actor, keyId: this.def.actorKeyId, audience: this.def.type, role: ActingAdmin.role() });
  }

  /**
   * @param {string} method
   * @param {string} path
   * @param {{ body?: unknown, raw?: BodyInit|null, headers?: Record<string, string>, auth?: 'apiKey'|'metrics'|'none', timeoutMs?: number, distinguishTimeout?: boolean, signal?: AbortSignal, relay?: boolean }} [o]
   *   `relay`: the answer's body is passed on to the browser, so the timeout covers the headers and then each pause in the body, not the whole transfer.
   * @returns {Promise<Response>}
   */
  async request(method, path, o = {}) {
    /** @type {Record<string, string>} */
    const headers = { accept: 'application/json, text/plain;q=0.9, */*;q=0.1', ...RequestContext.get()?.propagationHeaders() };
    const auth = o.auth ?? 'apiKey';
    if (auth === 'apiKey') Object.assign(headers, this.#actorHeaders());
    Object.assign(headers, o.headers);
    if (auth === 'apiKey' && this.def.apiKey) headers.authorization = `Bearer ${this.def.apiKey}`;
    if (auth === 'metrics' && this.def.metricsToken) headers.authorization = `Bearer ${this.def.metricsToken}`;
    let body = o.raw;
    if (o.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(o.body);
    }
    try {
      const ms = o.timeoutMs ?? this.timeoutMs;
      /** @type {RequestInit} */
      const init = {
        method, headers, body, redirect: 'error',
        ...(body && typeof body === 'object' && ('pipe' in /** @type {any} */ (body) || 'getReader' in /** @type {any} */ (body)) ? { duplex: 'half' } : {}),
      };
      if (o.relay) return await RelayedResponse.fetch(this.fetch, `${this.def.url}${path}`, { ...init, signal: o.signal }, ms);
      const timeoutSignal = AbortSignal.timeout(ms);
      return await this.fetch(`${this.def.url}${path}`, { ...init, signal: o.signal ? AbortSignal.any([o.signal, timeoutSignal]) : timeoutSignal });
    } catch (err) {
      throw this.#failed(err, o);
    }
  }

  /** The error of a call without a (whole) answer. @param {unknown} err @param {{ distinguishTimeout?: boolean }} o */
  #failed(err, { distinguishTimeout = false }) {
    const msg = err instanceof Error ? err.message : String(err);
    const timeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    const gatewayTimeout = timeout && distinguishTimeout;
    return new ServiceError(`${this.def.id} ${timeout ? 'timed out' : `unreachable: ${msg}`}`, {
      statusCode: gatewayTimeout ? 504 : 502,
      code: gatewayTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      service: this.def.id,
    });
  }

  /**
   * The body of an answer to {@link request}, whose timeout covers it as well (a relayed one: each pause in it). A body that breaks off or
   * does not end in time is the same ServiceError as no answer, one over `maxBytes` is `UPSTREAM_TOO_LARGE`.
   * @param {Response} res @param {{ maxBytes?: number, distinguishTimeout?: boolean }} [o]
   */
  async text(res, { maxBytes = ServiceClient.MAX_BYTES, distinguishTimeout } = {}) {
    try {
      return await ResponseBody.text(res, maxBytes);
    } catch (err) {
      if (err instanceof ResponseTooLargeError) throw new ServiceError(`${this.def.id} sent more than ${maxBytes} bytes`, { statusCode: 502, code: 'UPSTREAM_TOO_LARGE', service: this.def.id });
      throw this.#failed(err, { distinguishTimeout });
    }
  }

  /** A non-2xx answer as a ServiceError with the service's own code, message and details. @param {Response} res */
  async refused(res) {
    /** @type {any} */
    let data = null;
    try { data = JSON.parse(await ResponseBody.snippet(res, ServiceClient.MAX_ERROR_BYTES)); } catch { /* not JSON */ }
    return new ServiceError(data?.error?.message ?? `${this.def.id} responded ${res.status}`, { statusCode: res.status, code: data?.error?.code, details: data?.error?.details, service: this.def.id });
  }

  /**
   * JSON request; non-2xx becomes a ServiceError with the service's own code and message.
   * @template T
   * @param {string} method
   * @param {string} path
   * @param {Parameters<ServiceClient['request']>[2]} [o]
   * @returns {Promise<T>}
   */
  async json(method, path, o) {
    return (await this.jsonWithStatus(method, path, o)).data;
  }

  /**
   * Like `json`, but also tells the success status, for the few answers where it carries meaning
   * (201 created against 200 replaced or deduplicated).
   * @template T
   * @param {string} method
   * @param {string} path
   * @param {Parameters<ServiceClient['request']>[2]} [o]
   * @returns {Promise<{ status: number, data: T }>}
   */
  async jsonWithStatus(method, path, o) {
    const res = await this.request(method, path, o);
    if (res.status === 204) return { status: 204, data: /** @type {T} */ (null) };
    if (!res.ok) throw await this.refused(res);
    const text = await this.text(res, o);
    /** @type {any} */
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }

  /** Events that used up their attempts towards atc-webhook-out (payments, media, notify). @param {{ limit?: string, cursor?: string }} [q] */
  outboxDead(q = {}) {
    const p = new URLSearchParams();
    for (const k of /** @type {const} */ (['limit', 'cursor'])) if (q[k]) p.set(k, /** @type {string} */ (q[k]));
    return this.json('GET', `/v1/outbox/dead?${p}`);
  }

  /** Gives dead events a new set of attempts. @param {{ seqs: number[] } | { all: true }} body */
  requeueDead(body) {
    return this.json('POST', '/v1/outbox/dead/requeue', { body });
  }

  /** @returns {Promise<{ health: boolean, ready: boolean, readyDetail: unknown, latencyMs: number }>} */
  async status() {
    const started = Date.now();
    const probe = async (/** @type {string} */ path) => {
      try {
        const res = await this.request('GET', path, { auth: 'none', timeoutMs: 3_000 });
        const text = await this.text(res);
        let detail = null;
        try { detail = JSON.parse(text); } catch { detail = text.slice(0, 200); }
        return { ok: res.ok, detail };
      } catch {
        return { ok: false, detail: null };
      }
    };
    const [health, ready] = await Promise.all([probe('/health'), probe('/ready')]);
    return { health: health.ok, ready: ready.ok, readyDetail: ready.detail, latencyMs: Date.now() - started };
  }

  /**
   * `/v1/info` (Stage 7), tolerant of an unreachable service, a service too old to have the
   * route (404), or a malformed body — the console's About view must degrade gracefully in a
   * mixed-version rollout, never crash the page for one bad or outdated service.
   * @returns {Promise<{ ok: true, data: Record<string, unknown> } | { ok: false, error: string }>}
   */
  async info() {
    let text;
    try {
      const res = await this.request('GET', '/v1/info', { auth: 'none', timeoutMs: 3_000 });
      if (!res.ok) {
        await ResponseBody.discard(res);
        return { ok: false, error: res.status === 404 ? 'no /v1/info (older version)' : `responded ${res.status}` };
      }
      text = await this.text(res);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    try {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'malformed /v1/info response' };
      return { ok: true, data };
    } catch {
      return { ok: false, error: 'malformed /v1/info response (not JSON)' };
    }
  }

  /** Raw Prometheus samples, or null when the service exposes no metrics to us. */
  async metricsSamples() {
    const auth = this.def.type === 'atc-gateway' ? 'metrics' : 'apiKey';
    if (auth === 'metrics' && !this.def.metricsToken) return null;
    const res = await this.request('GET', '/metrics', { auth });
    if (!res.ok) throw new ServiceError(`${this.def.id} metrics responded ${res.status}`, { statusCode: res.status, service: this.def.id });
    return PrometheusText.parse(await this.text(res));
  }
}
