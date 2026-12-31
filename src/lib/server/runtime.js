import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConsoleLogger } from '@atc-web/atc-service-core/log';
import { Config } from '../../config.js';
import { ConsoleError } from '../../domain/errors.js';
import { PasswordHasher } from '../../crypto/password.js';
import { TotpKeyring } from '../../crypto/totp-keyring.js';
import { Database } from '../../db.js';
import { DbHealth } from '../../db-health.js';
import { ConsoleAuth } from '../../domain/console-auth.js';
import { AdminService } from '../../domain/admin-service.js';
import { AuditEvents } from '../../domain/audit-events.js';
import { Maintenance } from '../../maintenance.js';
import { RateLimiter } from '../../rate-limiter.js';
import { ServiceClients } from '../../services/clients.js';
import { OpenApiDocuments } from '../../services/openapi-documents.js';
import { ServiceRegistry } from '../../services/registry.js';
import { AdminStore } from '../../store/admin-store.js';
import { AuditStore } from '../../store/audit-store.js';
import { SessionStore } from '../../store/session-store.js';
import { ServiceSettingsStore } from '../../store/service-settings-store.js';
import { AuditClient } from '@atc-web/atc-service-core/audit';

const RUNTIME_STATE = Symbol.for('atc.console.sveltekit.runtime');

class SilentLogger {
  trace() {}
  debug() {}
  info() {}
  warn() {}
  error() {}
  fatal() {}
  child() { return this; }
}

/** Process-owned resources shared by every SvelteKit request. */
export class ConsoleRuntime {
  /** @param {Config} config */
  constructor(config) {
    this.config = config;
    this.log = /** @type {any} */ (config.logLevel === 'silent'
      ? new SilentLogger()
      : new ConsoleLogger({ level: /** @type {any} */ (config.logLevel), bindings: { service: 'atc-console', runtime: 'sveltekit' } }));
    this.version = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')).version;
    const serviceCoreSource = import.meta.resolve('@atc-web/atc-service-core/config');
    this.serviceCoreVersion = JSON.parse(readFileSync(new URL('../package.json', serviceCoreSource), 'utf8')).version;
    this.openapi = readFileSync(resolve(process.cwd(), 'openapi.yaml'));
    this.state = 'initialized';
    this.closed = false;

    this.db = new Database(config.dbPath, { backupDir: config.dbBackupDir });
    try {
      const keyring = config.secretsKey
        ? new TotpKeyring({ current: config.secretsKey, previous: config.secretsPreviousKey })
        : null;
      const resealed = AdminStore.reseal(this.db, keyring);
      this.log.info({ resealed }, 'reseal');
      this.admins = new AdminStore(this.db, keyring);
      this.sessions = new SessionStore(this.db);
      this.audit = new AuditStore(this.db);
      this.serviceSettings = new ServiceSettingsStore(this.db);
      this.dbHealth = new DbHealth({ db: this.db, audit: this.audit });
      this.hasher = new PasswordHasher({ logN: config.scryptLogN });
      this.auth = new ConsoleAuth({
        admins: this.admins,
        sessions: this.sessions,
        audit: this.audit,
        hasher: this.hasher,
        keyring,
        log: this.log.child({ component: 'auth' }),
        options: {
          sessionTtlMs: config.sessionTtlMin * 60_000,
          sessionIdleMs: config.sessionIdleMin * 60_000,
          loginMaxFailures: config.loginMaxFailures,
          lockoutMs: config.loginLockoutMin * 60_000,
          totpIssuer: config.totpIssuer,
        },
      });
      this.adminService = new AdminService({
        admins: this.admins,
        sessions: this.sessions,
        audit: this.audit,
        hasher: this.hasher,
        knownService: (id) => this.registry.get(id) !== undefined,
      });
      this.limiter = new RateLimiter();
      this.m4 = null;
      this.maintenance = new Maintenance({
        sessions: this.sessions,
        audit: this.audit,
        log: this.log.child({ component: 'maintenance' }),
        options: {
          sessionIdleMs: config.sessionIdleMin * 60_000,
          auditRetentionDays: config.auditRetentionDays,
        },
      });
    } catch (err) {
      this.db.close();
      this.closed = true;
      this.state = 'failed';
      throw err;
    }
  }

  start() {
    if (this.state === 'ready') return;
    if (this.state !== 'initialized') throw new Error(`runtime cannot start from ${this.state}`);
    this.maintenance.start();
    this.state = 'ready';
    // The log is forwarded from the first entry, a sign-in included, not from the first service request.
    if (this.m4) this.m4.forwarder.start();
    else {
      try {
        this.prepareM4();
      } catch (err) {
        // The console still starts: /ready and every service page report it, and each tries again.
        this.log.error({ err }, 'services file not loaded');
      }
    }
  }

  /** Load the fixed downstream registry and clients once: at start, or later if that failed. */
  prepareM4() {
    if (this.m4) return this.m4;
    const registry = ServiceRegistry.load(this.config.servicesFile);
    for (const { id, polling } of this.serviceSettings.polling()) if (registry.get(id)) registry.updatePolling(id, polling);
    const clients = new ServiceClients(registry, { timeoutMs: this.config.serviceTimeoutMs });
    const docs = new OpenApiDocuments(clients);
    const auditService = registry.ofType('atc-audit')[0];
    const forwarder = new AuditClient({
      target: auditService?.apiKey ? { url: auditService.url, apiKey: auditService.apiKey } : null,
      logger: this.log,
    });
    this.audit.onRecord = (entry, at) => { forwarder.record(AuditEvents.fromLogEntry(entry, at)); };
    this.m4 = { registry, clients, docs, forwarder };
    if (this.state === 'ready') forwarder.start();
    return this.m4;
  }

  get registry() { return this.prepareM4().registry; }
  get clients() { return this.prepareM4().clients; }
  get docs() { return this.prepareM4().docs; }

  /** Ready means: started, the database answers, and `services.json` with its keys loads. */
  checkReadiness() {
    if (this.state !== 'ready') throw new Error('runtime is not ready');
    this.db.ping();
    this.prepareM4();
  }

  /** @returns {number} */
  get schemaVersion() {
    return this.db.schemaVersion;
  }

  beginShutdown() {
    if (this.state === 'stopped' || this.state === 'stopping') return;
    this.state = 'stopping';
    this.maintenance.stop();
  }

  /**
   * Shutdown order after the HTTP server has closed: forward the last console log entries to the
   * audit service within `AUDIT_DRAIN_MS`, close the forwarder, then the database.
   */
  async finishShutdown() {
    this.beginShutdown();
    if (this.m4) {
      const drained = await this.m4.forwarder.drain({ timeoutMs: this.config.auditDrainMs });
      if (drained.pending) this.log.warn({ pending: drained.pending, timedOut: drained.timedOut }, 'console log entries not forwarded to the audit service before shutdown');
      await this.m4.forwarder.close();
    }
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
    this.state = 'stopped';
  }
}

/** Process-wide access to the single runtime instance. */
export class Runtime {
  /** What a request that arrives while the console stops is told to wait. */
  static RETRY_AFTER_SEC = 5;

  static #holder() {
    const globalState = /** @type {any} */ (globalThis);
    if (!globalState[RUNTIME_STATE]) globalState[RUNTIME_STATE] = { runtime: null, initializations: 0 };
    return /** @type {{ runtime: ConsoleRuntime|null, initializations: number }} */ (globalState[RUNTIME_STATE]);
  }

  /**
   * Resolve the process runtime exactly once. The global symbol keeps the singleton intact when
   * adapter-node bundles this module while the process wrapper imports its source copy.
   * @param {{ config?: Config, env?: NodeJS.ProcessEnv, start?: boolean }} [options]
   */
  static initialize({ config, env = process.env, start = true } = {}) {
    const state = Runtime.#holder();
    if (!state.runtime) {
      state.runtime = new ConsoleRuntime(config ?? Config.fromEnv(env));
      state.initializations += 1;
    }
    if (start && state.runtime.state === 'initialized') state.runtime.start();
    return state.runtime;
  }

  static get() {
    const runtime = Runtime.initialize();
    if (Runtime.isStopping(runtime)) throw new ConsoleError('SHUTTING_DOWN', 'the console is shutting down', { retryAfterSec: Runtime.RETRY_AFTER_SEC });
    return runtime;
  }

  /** The runtime whatever its state, for the request hook to answer 503 while shutting down. */
  static peek() {
    return Runtime.initialize();
  }

  /** @param {ConsoleRuntime} runtime */
  static isStopping(runtime) {
    return runtime.state === 'stopping' || runtime.state === 'stopped';
  }

  static diagnostics() {
    const state = Runtime.#holder();
    return {
      initializations: state.initializations,
      state: state.runtime?.state ?? 'absent',
      maintenanceActive: Boolean(state.runtime?.maintenance.timer),
    };
  }
}
