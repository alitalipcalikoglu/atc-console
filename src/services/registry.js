import { readFileSync } from 'node:fs';
import { ConfigError } from '../config.js';

/** @typedef {import('../types.js').ServiceDef} ServiceDef */
/** @typedef {import('../types.js').ServiceType} ServiceType */

const TYPES = new Set(['atc-notify', 'atc-auth', 'atc-media', 'atc-gateway', 'atc-audit', 'atc-shortlink', 'atc-flags', 'atc-scheduler', 'atc-webhook-out', 'atc-search', 'atc-ratelimit', 'atc-geo', 'atc-content', 'atc-export', 'atc-render', 'atc-queue', 'atc-backup', 'atc-status', 'atc-payments']);

/** Types that take a signed `X-Actor` from the console (`ACTOR_KEYS` and `ACTOR_SIGNING_KEY` on their side). */
const ACTOR_TYPES = new Set(['atc-content', 'atc-export', 'atc-flags', 'atc-render']);

/**
 * Loads and validates services.json and resolves secrets from the environment. The file is only read:
 * auto-refresh settings changed in the console live in its database and are applied on top.
 */
export class ServiceRegistry {
  static POLL_MIN_SEC = 5;
  static POLL_MAX_SEC = 3600;

  /** @param {ServiceDef[]} services */
  constructor(services) {
    this.services = services;
    /** @type {Map<string, ServiceDef>} */
    this.byId = new Map(services.map((s) => [s.id, s]));
  }

  /**
   * @param {string} path
   * @param {NodeJS.ProcessEnv} [env]
   */
  static load(path, env = process.env) {
    let raw;
    try {
      raw = readFileSync(path, 'utf8');
    } catch (err) {
      throw new ConfigError(`cannot read services file ${path}: ${err instanceof Error ? err.message : String(err)}`);
    }
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch (err) {
      throw new ConfigError(`services file is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
    return ServiceRegistry.parse(doc, env);
  }

  /**
   * @param {unknown} doc
   * @param {NodeJS.ProcessEnv} env
   */
  static parse(doc, env) {
    if (typeof doc !== 'object' || doc === null || !Array.isArray(/** @type {any} */ (doc).services)) throw new ConfigError('services file must be an object with a "services" array');
    const list = /** @type {unknown[]} */ (/** @type {any} */ (doc).services);
    if (list.length === 0) throw new ConfigError('services must contain at least one service');
    const services = list.map((item, i) => ServiceRegistry.#service(item, `services[${i}]`, env));
    if (new Set(services.map((s) => s.id)).size !== services.length) throw new ConfigError('service ids must be unique');
    ServiceRegistry.#assertSigningKeys(services);
    return new ServiceRegistry(services);
  }

  /**
   * A signing key speaks for every admin at the service that holds it, so no service may know the key
   * of another, and it must not double as an API key.
   * @param {ServiceDef[]} services
   */
  static #assertSigningKeys(services) {
    const taken = new Map(services.flatMap((s) => (s.apiKey ? [[s.apiKey, `the API key of ${s.id}`]] : [])));
    for (const s of services) {
      if (!s.actorSigningKey) continue;
      const other = taken.get(s.actorSigningKey);
      if (other) throw new ConfigError(`the actor signing key of ${s.id} is the same as ${other}; every service needs its own`);
      taken.set(s.actorSigningKey, `the actor signing key of ${s.id}`);
    }
  }

  /**
   * @param {unknown} item
   * @param {string} where
   * @param {NodeJS.ProcessEnv} env
   * @returns {ServiceDef}
   */
  static #service(item, where, env) {
    if (typeof item !== 'object' || item === null) throw new ConfigError(`${where} must be an object`);
    const o = /** @type {Record<string, unknown>} */ (item);
    const id = ServiceRegistry.#string(o.id, `${where}.id`, 1, 40);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new ConfigError(`${where}.id must be lower-case letters, digits and dashes`);
    const type = ServiceRegistry.#string(o.type, `${where}.type`, 1, 20);
    if (!TYPES.has(type)) throw new ConfigError(`${where}.type must be one of ${[...TYPES].join(', ')}`);
    const url = ServiceRegistry.#origin(o.url, `${where}.url`);
    const publicUrl = o.publicUrl === undefined || o.publicUrl === null ? null : ServiceRegistry.#origin(o.publicUrl, `${where}.publicUrl`);
    const label = o.label === undefined ? id : ServiceRegistry.#string(o.label, `${where}.label`, 1, 60);
    let apiKey = null;
    let metricsToken = null;
    const actorSigningKey = o.actorSigningKeyEnv === undefined || o.actorSigningKeyEnv === null ? null : ServiceRegistry.#secret(o.actorSigningKeyEnv, `${where}.actorSigningKeyEnv`, env);
    if (actorSigningKey && !ACTOR_TYPES.has(type)) throw new ConfigError(`${where}.actorSigningKeyEnv is only for ${[...ACTOR_TYPES].join(', ')}`);
    const actorKeyId = o.actorKeyId === undefined ? 'atc-console' : ServiceRegistry.#string(o.actorKeyId, `${where}.actorKeyId`, 1, 64);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(actorKeyId)) throw new ConfigError(`${where}.actorKeyId must match [A-Za-z0-9_-]{1,64}`);
    if (type === 'atc-gateway') {
      if (o.metricsTokenEnv !== undefined && o.metricsTokenEnv !== null) metricsToken = ServiceRegistry.#secret(o.metricsTokenEnv, `${where}.metricsTokenEnv`, env);
    } else {
      if (o.apiKeyEnv === undefined) throw new ConfigError(`${where}.apiKeyEnv is required for type "${type}"`);
      apiKey = ServiceRegistry.#secret(o.apiKeyEnv, `${where}.apiKeyEnv`, env);
    }
    return { id, type: /** @type {ServiceType} */ (type), url, apiKey, metricsToken, actorSigningKey, actorKeyId, publicUrl, label, polling: ServiceRegistry.parsePolling(o.polling, `${where}.polling`) };
  }

  /**
   * @param {unknown} v
   * @param {string} where
   * @returns {{ enabled: boolean, intervalSec: number }}
   */
  static parsePolling(v, where) {
    if (v === undefined || v === null) return { enabled: false, intervalSec: 30 };
    if (typeof v !== 'object' || Array.isArray(v)) throw new ConfigError(`${where} must be an object`);
    const o = /** @type {Record<string, unknown>} */ (v);
    const enabled = o.enabled === undefined ? false : o.enabled;
    if (typeof enabled !== 'boolean') throw new ConfigError(`${where}.enabled must be true or false`);
    const intervalSec = o.intervalSec === undefined ? 30 : o.intervalSec;
    if (typeof intervalSec !== 'number' || !Number.isInteger(intervalSec) || intervalSec < ServiceRegistry.POLL_MIN_SEC || intervalSec > ServiceRegistry.POLL_MAX_SEC) {
      throw new ConfigError(`${where}.intervalSec must be an integer between ${ServiceRegistry.POLL_MIN_SEC} and ${ServiceRegistry.POLL_MAX_SEC}`);
    }
    return { enabled, intervalSec };
  }

  /**
   * Change a service's auto-refresh setting.
   * @param {string} id
   * @param {unknown} polling
   * @returns {ServiceDef}
   */
  updatePolling(id, polling) {
    const def = this.byId.get(id);
    if (!def) throw new ConfigError(`unknown service "${id}"`);
    const updated = { ...def, polling: ServiceRegistry.parsePolling(polling, 'polling') };
    this.services = this.services.map((s) => (s.id === id ? updated : s));
    this.byId.set(id, updated);
    return updated;
  }

  /**
   * @param {unknown} v
   * @param {string} where
   * @param {NodeJS.ProcessEnv} env
   */
  static #secret(v, where, env) {
    const name = ServiceRegistry.#string(v, where, 1, 100);
    if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new ConfigError(`${where} must name an environment variable (UPPER_SNAKE_CASE)`);
    const value = env[name]?.trim();
    if (!value) throw new ConfigError(`${where} refers to ${name}, which is not set`);
    if (value.length < 32) throw new ConfigError(`${name} must be at least 32 characters`);
    return value;
  }

  /**
   * @param {unknown} v
   * @param {string} where
   * @param {number} min
   * @param {number} max
   */
  static #string(v, where, min, max) {
    if (typeof v !== 'string' || v.trim().length < min || v.length > max) throw new ConfigError(`${where} must be a string of ${min}..${max} characters`);
    return v.trim();
  }

  /**
   * @param {unknown} v
   * @param {string} where
   */
  static #origin(v, where) {
    const s = ServiceRegistry.#string(v, where, 1, 500);
    let u;
    try {
      u = new URL(s);
    } catch {
      throw new ConfigError(`${where} must be an absolute URL`);
    }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) {
      throw new ConfigError(`${where} must be a bare origin like http://host:port`);
    }
    return u.origin;
  }

  /**
   * @param {string} id
   * @returns {ServiceDef|undefined}
   */
  get(id) {
    return this.byId.get(id);
  }

  /** @param {ServiceType} type */
  ofType(type) {
    return this.services.filter((s) => s.type === type);
  }

  /** Public description without secrets. */
  describe() {
    return this.services.map((s) => ({ id: s.id, type: s.type, label: s.label, url: s.url, publicUrl: s.publicUrl, hasMetrics: s.type !== 'atc-gateway' || s.metricsToken !== null, polling: s.polling }));
  }
}
