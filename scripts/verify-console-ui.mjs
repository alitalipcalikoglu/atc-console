/**
 * Real-Chrome checks of console behaviour that only shows in a browser: switching between two
 * instances of one service type, lists whose answers arrive late, nested dialogs, the confirmation
 * in front of consequential actions, the phone menu and the layout probe. The services are fixture
 * servers that record what reaches them and can delay an answer.
 *
 * Every scenario runs even when an earlier one fails; `UI_ONLY=<substring>` runs a subset, and
 * `M7_ARTIFACT_DIR=<dir>` keeps the screenshots.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { BrowserHarness, Wait } from './lib/browser-harness.mjs';
import { probe } from './overflow-probe.js';
import { Totp } from '../src/crypto/totp.js';

const harness = new BrowserHarness('console-ui-browser');
const at = new Date().toISOString();

/**
 * @typedef {{ status?: number, body?: any, delay?: number }} Answer
 * @typedef {(url: URL, method: string) => Answer} Handler
 */

/** One instance of a service: answers by path, records every request. */
class Fixture {
  /** @param {string} id @param {string} type @param {Record<string, any>} routes `GET /v1/x` → body or {@link Handler} */
  constructor(id, type, routes) {
    this.id = id;
    this.type = type;
    this.routes = routes;
    /** @type {{ method: string, url: string }[]} */ this.seen = [];
    /** @type {Record<string, any>} per scenario */ this.over = {};
    this.server = createServer((request, response) => {
      const url = new URL(String(request.url), 'http://fixture');
      const method = String(request.method);
      this.seen.push({ method, url: String(request.url) });
      request.resume();
      const key = `${method} ${url.pathname}`;
      const route = this.over[key] ?? this.routes[key];
      /** @type {Answer} */
      const answer = typeof route === 'function' ? route(url, method) : route === undefined ? { status: 404, body: { error: { code: 'NOT_FOUND', message: `no fixture for ${key}` } } } : { body: route };
      // Answered only once the body has arrived, as the services do: an early answer breaks a chunk that is
      // still being sent, and the uploader then sends it again.
      request.on('end', () => setTimeout(() => {
        response.writeHead(answer.status ?? 200, { 'content-type': 'application/json' });
        response.end(JSON.stringify(answer.body ?? {}));
      }, answer.delay ?? 0));
    });
    this.port = 0;
  }

  async listen() {
    this.port = await Wait.freePort();
    await new Promise((done) => this.server.listen(this.port, '127.0.0.1', () => done(null)));
  }

  close() {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(() => done(null)));
  }

  /** Requests of one method whose URL contains `part`. @param {string} method @param {string} part */
  got(method, part) { return this.seen.filter((r) => r.method === method && r.url.includes(part)); }
}

const flag = (/** @type {string} */ key, /** @type {boolean} */ enabled = false) => ({ key, kind: 'boolean', description: '', stale: false, archived: false, tags: [], prerequisites: [], createdBy: 'shop', createdAt: at, updatedAt: at, environments: { prod: { enabled, percentage: 100, rules: [], variations: [], value: true, offValue: false, version: 1, updatedAt: at, updatedBy: 'shop' }, staging: { enabled: false, percentage: 100, rules: [], variations: [], value: true, offValue: false, version: 1, updatedAt: at, updatedBy: 'shop' } } });
const flagStats = { flags: { total: 1, stale: 0, archived: 0 }, segments: 0, changes: { pending: 0 }, environments: ['prod', 'staging'].map((env) => ({ env, version: 1, enabled: 0, evaluations: 0 })) };
const page = (/** @type {any[]} */ items, /** @type {string|null} */ nextCursor = null) => ({ items, nextCursor });

const flagRoutes = (/** @type {string} */ name) => ({
  'GET /v1/flags': page([flag(name)]),
  'GET /v1/stats': flagStats,
  [`GET /v1/flags/${name}`]: { flag: flag(name), history: [] },
  [`GET /v1/flags/${name}/history`]: page([]),
  'GET /v1/segments': page([]),
  [`PATCH /v1/flags/${name}/envs/prod`]: { state: flag(name, true).environments.prod },
  [`POST /v1/flags/${name}/envs/prod/copy`]: { state: flag(name).environments.staging },
});
const file = { id: 'f1', name: 'logo.png', mime: 'application/pdf', size: 10, width: null, height: null, visibility: 'private', owner: null, sha256: 'a'.repeat(64), createdAt: at, tags: [], urls: {} };
const queue = { name: 'emails', description: '', visibilitySec: 30, maxAttempts: 5, backoffBaseSec: 5, backoffMaxSec: 60, defaultTtlSec: 0, deadLetterQueue: null, maxDepth: 0, push: null, paused: false };
const monitor = { id: 'shop', name: 'Shop health', kind: 'http', method: 'GET', url: 'http://shop.test/health', intervalSec: 60, timeoutMs: 5000, expectStatus: [200], failThreshold: 2, state: 'up', paused: false, public: true, origin: 'api', deletable: true, createdBy: 'ops', nextCheckAt: at, lastCheck: { ok: true, status: 200, latencyMs: 9 } };
const schedule = { id: 'exs_1', name: 'Nightly users', source: 'users', format: 'csv', cron: '0 3 * * *', timezone: 'UTC', enabled: true, nextRunAt: at, lastRunAt: null, lastExportId: null, createdBy: 'ops', createdAt: at, columns: [], filters: {}, delimiter: ',', compress: false, bom: false };
const job = { name: 'nightly', description: '', schedule: { cron: '0 3 * * *', timezone: 'UTC' }, enabled: true, disabledReason: null, nextRunAt: at, lastRunAt: null, lastStatus: null, tags: [], target: { url: 'http://shop.test/run', method: 'POST' }, consecutiveFailures: 0 };
const user = { id: 'u1', email: 'ann@example.com', name: 'Ann', status: 'active', emailVerified: true, mustChangePassword: false, lockedUntil: null, roles: [], createdAt: at, updatedAt: at, lastLoginAt: null, mfa: { totp: false, passkeys: 0 } };
const index = { name: 'products', description: '', documents: 0, fields: [{ name: 'title', type: 'text', searchable: true }], typoTolerance: true, facets: [], sortable: [], weights: { title: 5, body: 1, tags: 3 }, language: 'none', synonyms: [], stopwords: [], createdAt: at, updatedAt: at };

const customer = { id: 'cst_mv8abcde0123456789abcdef', email: 'ada.lovelace-with-a-long-address@example.com', name: 'Ada Lovelace', metadata: { plan: 'pro' }, provider: { name: 'stripe', id: 'cus_Qw1234567890abcdef' }, createdBy: 'shop', createdAt: at, updatedAt: at, anonymizedAt: null };
const payId = 'pay_mv8abcde0123456789abcdef';
const ledger = { items: [
  { seq: 2, paymentId: payId, kind: 'dispute', amount: -250000, currency: 'eur', ref: 'dp_1AbcdefGhijklmnop', at },
  { seq: 1, paymentId: payId, kind: 'charge', amount: 250000, currency: 'eur', ref: 'pi_3AbcdefGhijklmnopqrstuv', at },
], balance: [{ currency: 'eur', charged: 250000, refunded: 0, disputed: 250000, net: 0, entries: 2 }], nextCursor: null };
/** The dead events a service keeps; a requeue empties the list. @param {string} type @param {boolean} [subject] */
const deadRoutes = (type, subject = false) => {
  let dead = [{ seq: 41, type, ...(subject ? { subject: payId } : {}), data: { id: payId, note: 'x'.repeat(90) }, attempts: 20, lastError: 'atc-webhook-out responded 503 Service Unavailable: the queue is full and will not take more events', createdAt: at, deadAt: at }];
  return {
    'GET /v1/outbox/dead': () => ({ body: page(dead) }),
    'POST /v1/outbox/dead/requeue': () => { const requeued = dead.length; dead = []; return { body: { requeued } }; },
  };
};

const owned = { ...file, id: 'fil_mv8abcde0123456789abcdef', name: 'quarterly-report-with-a-long-name.pdf', owner: 'storefront-api', endUser: 'user-7f3a9c21-b6d4-4e0a-9d15-0c2b8a4e6f10', size: 2_500_000 };
const usage = { keyId: 'console', endUser: null, usedBytes: 734_003_200, retainedBytes: 12_582_912, quotaBytes: 5_368_709_120, maxUploadBytes: 104_857_600 };
/** The upload ticket of a 9 MiB file: three chunks. */
const uploadToken = 't'.repeat(43);
const chunkPath = (/** @type {number} */ i) => `/v1/uploads/${uploadToken}/chunks/${i}`;
const uploadRoutes = {
  'POST /v1/uploads': { token: uploadToken, chunked: { chunkSize: 4 * 1024 * 1024, chunkCount: 3 } },
  [`PUT ${chunkPath(0)}`]: {}, [`PUT ${chunkPath(1)}`]: {}, [`PUT ${chunkPath(2)}`]: {},
  [`DELETE /v1/uploads/${uploadToken}`]: {},
};

const messageId = 'msg_mv8abcde0123456789abcdef';
const message = { id: messageId, keyId: 'shop', template: 'order-confirmation', to: ['ann@example.com', 'a.very.long.recipient.address.for.wrapping@subdomain.example.com'], status: 'failed', attempts: 5, maxAttempts: 5, lastError: 'some recipients were refused', providerId: '<20261230.abc@mail.example.com>', nextAttemptAt: null, sendAt: null, createdAt: at, updatedAt: at, sentAt: null, suppressed: [],
  rejected: [{ field: 'to', email: 'a.very.long.recipient.address.for.wrapping@subdomain.example.com', error: '550 5.1.1', permanent: true }, { field: 'bcc', error: '451 4.2.0', permanent: false }] };

const backupId = 'bk_mv8abcde0123456789abcdef';
const backup = { id: backupId, source: 'auth-db', status: 'ok', trigger: 'pre-restore', format: 'sqlite', encrypted: true, authenticated: false, file: 'auth-db/auth-db-20261230-120000.db.enc', size: 4_200_000, sha256: 'b'.repeat(64), pages: 10, error: null, createdBy: 'console', startedAt: at, finishedAt: at, durationMs: 120, verifiedAt: null, verified: null, drill: null, copy: null, keyId: 'k1' };
const sourceRow = (/** @type {string} */ id, /** @type {string} */ mediaCopy) => ({ id, kind: 'tree', file: `/srv/data/${id}`, exists: true, running: false, lastBackup: null, lastDrill: null, size: 1000, backups: 1, bytes: 1000, nextDueAt: null, mediaCopy });
const orphan = (/** @type {string} */ id) => ({ id, name: `auth-db-20261201-000000-${id}.db.enc`, size: 1_048_576 });
const reconciled = (/** @type {boolean} */ deleted) => ({ checked: 12, mediaFiles: 14, stored: 12, adopted: 0, requeued: 0, requeuedIds: [], orphans: deleted ? 1 : 2, orphanFiles: deleted ? [orphan('fil_b')] : [orphan('fil_a'), orphan('fil_b')], orphansDeleted: deleted ? ['fil_a'] : [], orphansKept: [] });
const imported = { files: 9, registered: 5, imported: 2, importedIds: [backupId], unauthenticated: 2, skipped: 2, skippedFiles: [{ source: 'auth-db', file: 'auth-db-20261201-000000.db', reason: 'the manifest signature does not hold' }], interrupted: false };

const policy = { name: 'login', description: '', algorithm: 'sliding', limits: [{ window: 60, limit: 10 }], dryRun: false, createdBy: 'shop', createdAt: at, updatedAt: at, last24h: { allowed: 5, denied: 0 }, activeSubjects: 1, overrides: 0, blocks: 0 };
const empty = { items: [], total: 0, nextCursor: null };

let usedTotpStep = 0;

const fixtures = [
  new Fixture('flags-a', 'atc-flags', flagRoutes('alpha')),
  new Fixture('flags-b', 'atc-flags', flagRoutes('beta')),
  new Fixture('rl-a', 'atc-ratelimit', {
    'GET /v1/policies/login': { policy }, 'GET /v1/policies/login/stats': { series: [], allowed: 0, denied: 0 },
    'GET /v1/policies/login/overrides': empty, 'GET /v1/policies/login/blocks': empty, 'GET /v1/policies/login/top': empty,
    'POST /v1/policies/login/blocks': { block: { subject: 'key_9' } }, 'PUT /v1/policies/login/overrides/key_9': { override: { subject: 'key_9' } },
  }),
  new Fixture('backup-a', 'atc-backup', {
    'GET /v1/stats': { sources: 2, backups: 1, bytes: 1000, failing: [], stale: [], running: [], intervalMin: 0, retentionCount: 7, retentionDays: 30, media: true, liveRestore: false, encrypted: true, drillIntervalHours: 0, mediaCopyRefused: ['media-files'], drillFailing: [] },
    'GET /v1/sources': { items: [sourceRow('auth-db', 'on'), sourceRow('media-files', 'self-containing')] },
    'GET /v1/backups': page([backup]),
    [`GET /v1/backups/${backupId}`]: { backup },
    'GET /v1/sources/auth-db/wal': page([]), 'GET /v1/sources/media-files/wal': page([]),
    'POST /v1/import': imported,
  }),
  new Fixture('notify-a', 'atc-notify', {
    'GET /v1/messages': page([message]),
    'GET /v1/suppressions': { items: [], counts: {}, nextCursor: null }, 'POST /v1/suppressions': { suppression: {} },
    [`GET /v1/messages/${messageId}`]: message,
    ...deadRoutes('message.failed'),
  }),
  new Fixture('media-a', 'atc-media', {
    'GET /v1/files': page([]), 'GET /v1/files/f1': { file }, 'PATCH /v1/files/f1': { file }, 'PUT /v1/files': { file },
    'GET /v1/usage': usage,
    [`GET /v1/files/${owned.id}`]: { file: owned },
    [`PUT /v1/files/${owned.id}/owner`]: { file: owned, previous: { owner: 'storefront-api', endUser: null } },
    ...deadRoutes('file.created'),
    ...uploadRoutes,
  }),
  new Fixture('media-b', 'atc-media', { 'GET /v1/files': page([]), 'PUT /v1/files': { file } }),
  new Fixture('auth-a', 'atc-auth', {
    'GET /v1/users': (url) => ({ body: url.searchParams.get('cursor') ? page([{ ...user, id: 'u2', email: 'anna@example.com' }]) : page([user], 'c1') }),
    'GET /v1/users/u1': { user, sessions: [], devices: [], events: [] },
    'GET /v1/users/u1/events': page([]),
    'GET /v1/users/u1/sessions': page([]),
    'GET /v1/users/u1/devices': { items: [] },
    'GET /v1/users/u1/passkeys': { items: [] },
    'POST /v1/password/forgot': {},
  }),
  new Fixture('queue-a', 'atc-queue', {
    'GET /v1/queues/emails': { queue, depth: { ready: 0, delayed: 0, leased: 0, dead: 0 }, oldestReadySec: null, counters: {} },
    'GET /v1/queues/emails/messages': page([]),
    'PUT /v1/queues/emails': { queue },
  }),
  new Fixture('status-a', 'atc-status', {
    'GET /v1/monitors/shop': { monitor, uptime: { '24h': { uptime: 100, avgMs: 9 }, '7d': { uptime: 100 }, '30d': { uptime: 100 } } },
    'GET /v1/monitors/shop/checks': page([]),
    'GET /v1/incidents': page([{ id: 'inc_1', monitorId: 'shop', state: 'open', startedAt: at, resolvedAt: null, error: 'down', updates: [], postmortem: null }]),
    'PUT /v1/monitors/shop': { monitor },
    'POST /v1/incidents/inc_1/updates': {},
  }),
  new Fixture('export-a', 'atc-export', {
    'GET /v1/schedules': page([schedule]),
    'GET /v1/sources': { items: [{ id: 'users', label: 'Users', columns: ['id'], filters: [] }] },
    'PATCH /v1/schedules/exs_1': { schedule },
  }),
  new Fixture('scheduler-a', 'atc-scheduler', {
    'GET /v1/jobs': page([job]), 'GET /v1/runs': page([]), 'GET /v1/pause': { paused: false, until: null },
    'GET /v1/stats': { jobs: { total: 1, enabled: 1, autoDisabled: 0, nextDueAt: null }, runs: { last24h: { succeeded: 0, failed: 0 } }, worker: { running: true, inFlight: 0, concurrency: 4 } },
    'PATCH /v1/jobs/nightly': { job: { ...job, enabled: false } },
  }),
  new Fixture('search-a', 'atc-search', {
    'GET /v1/indexes': { items: [] }, 'GET /v1/stats': { indexes: 0, documents: 0, searchesSinceStart: 0, dbBytes: 0 },
    'POST /v1/sync/content/storefront': { index: 'content-storefront', release: 12, removed: 140, indexed: 156, oversizedCount: 120, oversized: ['tr:legal.terms-and-conditions.distance-sales-agreement-long-form-text-of-the-whole-contract', 'en:legal.privacy'] },
    'GET /v1/indexes/products': { index }, 'PATCH /v1/indexes/products': { index },
    'POST /v1/indexes/products/search': { items: [], nextCursor: null, total: 0, facets: {} },
  }),
  new Fixture('payments-a', 'atc-payments', {
    'GET /v1/payments': page([]), 'GET /v1/stats': { provider: 'stripe', webhooks: 'enabled', webhookOut: 'enabled', byStatus: {}, volume24h: [], balance: [], outbox: { pending: 0, dead: 0 }, alerts: {} }, 'GET /v1/provider-events': page([]),
    'POST /v1/reconciliation': { checked: 3, mismatches: [], repaired: 1, truncated: false, provider: { listed: 2000, truncated: true }, errors: [{ step: 'adopt', id: 'pi_3AbcdefGhijklmnopqrstuv', code: 'PROVIDER_ERROR', message: 'the provider did not answer in time' }], orphans: [{ providerId: 'pi_3AbcdefGhijklmnopqrstuv', paymentId: payId, status: 'succeeded', amount: 250000, currency: 'eur', createdAt: at, adopted: true }, { providerId: 'pi_3ZbcdefGhijklmnopqrstuv', paymentId: payId, status: 'requires_capture', amount: 1200, currency: 'eur', createdAt: at, adopted: false }] },
    'GET /v1/ledger': ledger,
    ...deadRoutes('payment.succeeded', true),
    [`GET /v1/customers/${customer.id}`]: { customer },
    [`GET /v1/customers/${customer.id}/payment-methods`]: { items: [] },
    [`POST /v1/customers/${customer.id}/anonymize`]: { customer: { ...customer, anonymizedAt: at }, paymentMethodsDetached: 1, paymentsAnonymized: 4, remaining: 2 },
  }),
];
const fx = Object.fromEntries(fixtures.map((f) => [f.id, f]));

/** Page helpers, all on the running harness. */
class Ui {
  /** Mutating calls the browser made to the console's own API. @type {string[]} */
  static writes = [];

  static js(/** @type {string} */ expression) { return harness.evaluate(expression); }
  static wait(/** @type {string} */ expression, /** @type {string} */ label, timeout = 8000) { return harness.waitJs(expression, label, timeout); }
  static go(/** @type {string} */ path) { return harness.navigate(path); }
  static main() { return Ui.js(`document.querySelector('main')?.innerText ?? ''`); }

  /** A real mouse click in the middle of the element the expression yields, waiting until it exists. */
  static async click(/** @type {string} */ expression) {
    await Ui.wait(`(() => { const el = ${expression}; return Boolean(el && el.getBoundingClientRect().width && !el.disabled); })()`, `element ${expression}`);
    const point = /** @type {any} */ (await Ui.js(`(() => { const el = ${expression}; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`));
    for (const type of ['mousePressed', 'mouseReleased']) await harness.cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }

  /** Expression for the first element matching the selector whose text or label contains `text`. */
  static el(/** @type {string} */ selector, /** @type {string} */ text) {
    return `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => ((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')).includes(${JSON.stringify(text)}))`;
  }

  static async key(/** @type {string} */ key, modifiers = 0) {
    const code = /** @type {Record<string, number>} */ ({ Escape: 27, Tab: 9, k: 75 })[key];
    for (const type of ['rawKeyDown', 'keyUp']) await harness.cdp.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, modifiers });
    await Wait.sleep(80);
  }

  static type(/** @type {string} */ selector, /** @type {string} */ value, event = 'input') {
    return Ui.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  }

  /** Titles of the open dialogs, bottom to top. */
  static dialogs() { return /** @type {Promise<string[]>} */ (Ui.js(`[...document.querySelectorAll('[role=dialog]')].map((d) => d.querySelector('h2').innerText)`)); }

  /** Visible instance switch through the side navigation: a client-side navigation. */
  static async switchTo(/** @type {string} */ id) {
    const type = fx[id].type;
    await Ui.js(`document.querySelector('nav.nav a[href="/${type}/${id}"]').click()`);
    await Ui.wait(`location.pathname === '/${type}/${id}'`, `switch to ${id}`);
  }

  /** Clicks the confirm button when a confirmation is open. */
  static async confirmIfAsked() {
    await Wait.sleep(300);
    if ((await Ui.dialogs()).length) await Ui.click(`[...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1).querySelector('.dialog-foot button:last-child')`);
  }

  /** The layout probe; no page overflow, nothing outside its box, no open menu outside the viewport. */
  static async layout(/** @type {string} */ where) {
    const report = /** @type {any} */ (await Ui.js(`(${probe.toString()})()`));
    assert.equal(report.page, false, `${where}: page overflow`);
    assert.deepEqual(report.nested, [], `${where}: elements outside their parent`);
    assert.deepEqual(report.menus, [], `${where}: menus outside the viewport`);
  }

  static rowMenu() { return Ui.click(`document.querySelector('header [aria-haspopup=menu]')`); }
  static item(/** @type {string} */ text) { return Ui.click(Ui.el('[role=menu] button', text)); }
}

/**
 * A consequential control: clicking it opens a confirmation naming the target and sends nothing;
 * only the confirm button does.
 * @param {{ path: string, open: () => Promise<unknown>, names: string }} o
 */
async function asksFirst({ path, open, names }) {
  await Ui.go(path);
  await Ui.wait(`document.querySelector('.shell') !== null && !document.querySelector('.skeleton')`, `loaded ${path}`);
  await open();
  await Wait.sleep(400);
  const shown = /** @type {string} */ (await Ui.js(`[...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1)?.innerText ?? ''`));
  assert.ok(shown.includes(names), `the confirmation names "${names}", got: ${JSON.stringify(shown)}`);
  assert.deepEqual(Ui.writes, [], 'nothing is sent before the confirmation');
  for (const [width, height] of [[1280, 800], [375, 812]]) {
    await harness.viewport(width, height);
    await Wait.sleep(250);
    await Ui.layout(`${path} at ${width}`);
    await harness.screenshot(`confirm-${path.replaceAll('/', '_')}-${names.replaceAll(/\W+/g, '_')}-${width}`);
  }
  await harness.viewport(1280, 800);
  await Ui.click(`[...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1).querySelector('.dialog-foot button:last-child')`);
  await Wait.until(() => Ui.writes.length > 0, 'the confirmed action is sent', 5000);
}

/** A screen with its data: probed and captured at both widths. @param {string} path @param {string} name @param {() => Promise<unknown>} [open] */
async function look(path, name, open) {
  await Ui.go(path);
  await Ui.wait(`document.querySelector('.shell') !== null && !document.querySelector('.skeleton')`, `loaded ${path}`);
  if (open) await open();
  for (const [width, height] of [[1280, 800], [375, 812]]) {
    await harness.viewport(width, height);
    await Wait.sleep(300);
    await Ui.layout(`${name} at ${width}`);
    await harness.screenshot(`screen-${name}-${width}`);
  }
  await harness.viewport(1280, 800);
}

/** Waits for a text on the page or in a toast. @param {string} text */
const says = (text) => Ui.wait(`document.body.innerText.includes(${JSON.stringify(text)})`, `"${text}" is shown`);

/** Retrying dead events: one and all ask first, send and report. @param {Fixture} fixture @param {string} path */
async function requeues(fixture, path) {
  await look(path, `dead-${fixture.type}`);
  await look(path, `dead-detail-${fixture.type}`, () => Ui.click(`document.querySelector('tbody .row-link')`));
  Ui.writes.length = 0;
  await asksFirst({ path, names: '#41', open: () => Ui.click(`document.querySelector('tbody button.btn')`) });
  await says('1 event(s) queued again');
  await says('No undelivered events');
  assert.equal(fixture.got('POST', '/v1/outbox/dead/requeue').length, 1);
}

/** Picks files in the uploader, as the file dialog would. @param {[string, number][]} files name and size */
const pick = (files) => Ui.js(`(() => { const data = new DataTransfer(); for (const [name, size] of ${JSON.stringify(files)}) data.items.add(new File([new Uint8Array(size)], name, { type: 'application/pdf' })); const input = document.querySelector('#media-upload'); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const BIG = 9 * 1024 * 1024;

/** Probes and captures whatever is open now, at both widths. @param {string} name */
async function shoot(name) {
  for (const [width, height] of [[1280, 800], [375, 812]]) {
    await harness.viewport(width, height);
    await Wait.sleep(300);
    await Ui.layout(`${name} at ${width}`);
    await harness.screenshot(`screen-${name}-${width}`);
  }
  await harness.viewport(1280, 800);
}
const topButton = `[...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1).querySelector('.dialog-foot button:last-child')`;

/** @type {[string, () => Promise<void>][]} */
const scenarios = [
  ['backup: media copy state, unauthenticated records and the new filters', async () => {
    await look('/atc-backup/backup-a', 'backups');
    const text = await Ui.main();
    for (const part of ['Unauthenticated', 'Refused', 'Not copied to atc-media: media-files']) assert.ok(text.includes(part), part);
    await Ui.type('#bk-safety', 'true', 'change');
    await Ui.type('#bk-auth', 'false', 'change');
    await Wait.until(() => fx['backup-a'].got('GET', 'safety=true&authenticated=false').length > 0, 'both filters reach the service');
    await look(`/atc-backup/backup-a/backups/${backupId}`, 'backup-detail');
    assert.match(await Ui.main(), /nobody vouches for this file/);
  }],
  ['backup: importing unsigned files explains what is not proven and asks first', async () => {
    const path = '/atc-backup/backup-a';
    await asksFirst({ path, names: 'nobody vouches for', open: async () => {
      await Ui.rowMenu();
      await Ui.item('Import backup files');
      await Ui.click(`document.querySelector('#im-unsigned')`);
      await shoot('import');
      assert.match(String(await Ui.js(`document.querySelector('[role=dialog]').innerText`)), /Nothing proves who wrote such a file/);
      await Ui.click(topButton);
    } });
    await says('the manifest signature does not hold');
    assert.equal(fx['backup-a'].got('POST', '/v1/import').length, 1);
    await shoot('import-result');
  }],
  ['backup: orphaned files are deleted only when picked and typed', async () => {
    let calls = 0;
    fx['backup-a'].over = { 'POST /v1/reconcile': () => ({ body: reconciled(++calls > 1) }) };
    await Ui.go('/atc-backup/backup-a');
    await Ui.wait(`document.querySelector('header [aria-haspopup=menu]') !== null && !document.querySelector('.skeleton')`, 'loaded');
    await Ui.rowMenu();
    await Ui.item('Compare with media');
    await Ui.click(topButton);
    await says('Delete 0 file(s)');
    assert.equal(await Ui.js(`${Ui.el('[role=dialog] button', 'Delete 0')}.disabled`), true);
    await Ui.click(`document.querySelector('#or-fil_a')`);
    await shoot('orphans');
    Ui.writes.length = 0;
    await Ui.click(Ui.el('[role=dialog] button', 'Delete 1'));
    await Ui.wait(`document.querySelector('#confirm-word') !== null`, 'the typed confirmation');
    assert.equal(await Ui.js(`${topButton}.disabled`), true, 'the word is required');
    assert.deepEqual(Ui.writes, []);
    await shoot('orphans-confirm');
    await Ui.type('#confirm-word', 'backup-a');
    await Ui.click(topButton);
    await says('1 file(s) deleted');
    assert.equal(calls, 2);
    await shoot('orphans-deleted');
  }],
  ['search: syncing a content namespace asks first and shows what changed', async () => {
    const path = '/atc-search/search-a';
    const open = async () => { await Ui.click(Ui.el('header button', 'Sync content')); await Ui.type('#sy-ns', 'storefront'); };
    await asksFirst({ path, names: 'storefront will hold', open: async () => { await open(); await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`); } });
    await says('content-storefront');
    assert.equal(fx['search-a'].got('POST', '/v1/sync/content/storefront').length, 1);
    await says('120 text(s) were left out');
    await says('en:legal.privacy');
    await says('the first 2.');
    for (const [width, height] of [[1280, 800], [375, 812]]) {
      await harness.viewport(width, height);
      await Wait.sleep(300);
      await Ui.layout(`sync result at ${width}`);
      await harness.screenshot(`screen-sync-result-${width}`);
    }
  }],
  ['confirm: blocking a subject on a rate limit policy', async () => {
    await asksFirst({ path: '/atc-ratelimit/rl-a/policies/login', names: 'key_9', open: async () => {
      await Ui.click(Ui.el('header button', 'Block subject'));
      await Ui.type('#bf-subject', 'key_9');
      for (const [width, height] of [[375, 812], [1280, 800]]) {
        await harness.viewport(width, height);
        await Wait.sleep(400); // the navigation slides out of the way when the window narrows
        await Ui.layout(`block subject dialog at ${width}`);
        await harness.screenshot(`block-subject-dialog-${width}`);
      }
      await Ui.click(topButton);
    } });
    await says('Block saved');
    assert.equal(fx['rl-a'].got('POST', '/blocks').length, 1);
  }],
  ['confirm: an override that blocks asks, one that changes limits does not', async () => {
    const path = '/atc-ratelimit/rl-a/policies/login';
    const form = async (/** @type {boolean} */ block) => {
      await Ui.click(Ui.el('header button', 'Add override'));
      await Ui.type('#of-subject', 'key_9');
      if (block) await Ui.click(Ui.el('[role=dialog] .seg button', 'Block'));
      await Ui.click(topButton);
    };
    await asksFirst({ path, names: 'key_9', open: () => form(true) });
    await says('Override saved');
    Ui.writes.length = 0;
    await Ui.go(path);
    await form(false);
    await Wait.until(() => Ui.writes.length === 1, 'the limits override is sent', 5000);
    assert.equal(fx['rl-a'].got('PUT', '/overrides/key_9').length, 2);
  }],
  ['confirm: suppressing an address', async () => {
    await asksFirst({ path: '/atc-notify/notify-a/suppressions', names: 'bob@example.com', open: async () => {
      await Ui.click(Ui.el('header button', 'Suppress address'));
      await Ui.type('#sup-email', 'bob@example.com');
      await Ui.click(topButton);
    } });
    assert.equal(fx['notify-a'].got('POST', '/v1/suppressions').length, 1);
  }],
  ['confirm: changing which services an admin reaches', async () => {
    await asksFirst({ path: '/admins', names: 'flags-a', open: async () => {
      await Ui.click(`[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('viewer'))?.querySelector('[aria-haspopup=menu]')`);
      await Ui.item('Service access');
      await Ui.click(`document.querySelector('#es-flags-a')`);
      await Ui.click(topButton);
    } });
    await says('Service access saved');
    // Back to every service for the scenarios that follow.
    await Ui.click(`[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('viewer'))?.querySelector('[aria-haspopup=menu]')`);
    await Ui.item('Service access');
    await Ui.click(`document.querySelector('#es-flags-a')`);
    await Ui.click(topButton);
    await Ui.click(topButton);
    await Wait.until(() => Ui.writes.length === 2, 'the scope is cleared', 5000);
  }],
  ['notify: dead events are read and retried after a confirmation', () => requeues(fx['notify-a'], '/atc-notify/notify-a/dead-events')],
  ['notify: a message shows its refused recipients and that a retry reaches only them', async () => {
    await look(`/atc-notify/notify-a/messages/${messageId}`, 'message');
    const text = await Ui.main();
    for (const part of ['550 5.1.1', '451 4.2.0', 'address not shown', 'Retry sends to these recipients only']) assert.ok(text.includes(part), part);
    await look('/atc-notify/notify-a', 'messages');
  }],
  ['media: dead events are read and retried after a confirmation', () => requeues(fx['media-a'], '/atc-media/media-a/dead-events')],
  ['media: the list shows usage and end users and filters by them without putting an id in the address', async () => {
    fx['media-a'].over = { 'GET /v1/files': page([owned, { ...owned, id: 'f2', name: 'b.pdf', endUser: null }]) };
    await look('/atc-media/media-a', 'files', () => Ui.click(`document.querySelector('header [aria-label="List"]')`));
    assert.match(await Ui.main(), /700(\.\d)? MB[\s\S]*quota 5(\.\d)? GB/);
    assert.ok((await Ui.main()).includes(owned.endUser));
    await Ui.type('#media-enduser', owned.endUser);
    await Wait.until(() => fx['media-a'].got('GET', `endUser=${owned.endUser}`).length > 0, 'the end user filter reaches media');
    assert.equal(await Ui.js(`location.search.includes('user-')`), false);
    await Ui.click(`document.querySelector('#media-unassigned')`);
    await Wait.until(() => fx['media-a'].got('GET', 'unassigned=true').length > 0, 'the unassigned filter reaches media');
    assert.equal(fx['media-a'].got('GET', 'unassigned=true').some((r) => r.url.includes('endUser=')), false, 'the two filters exclude each other');
  }],
  ['media: giving a file to another end user asks first', async () => {
    const path = `/atc-media/media-a/files/${owned.id}`;
    await look(path, 'file');
    const change = async () => { await Ui.rowMenu(); await Ui.item('Change owner'); };
    await look(path, 'file-owner', change);
    Ui.writes.length = 0;
    await asksFirst({ path, names: 'user-42', open: async () => {
      await change();
      await Ui.type('#ow-user', 'user-42');
      await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
    } });
    await says('Owner changed');
    assert.equal(fx['media-a'].got('PUT', '/owner').length, 1);
  }],
  ['media: a 409 with missing chunks sends only those again', async () => {
    let completes = 0;
    fx['media-a'].over = { [`POST /v1/uploads/${uploadToken}/complete`]: () => (++completes === 1
      ? { status: 409, body: { error: { code: 'UPLOAD_INCOMPLETE', message: 'chunks are missing', details: { missing: [1] } } } }
      : { status: 201, body: { file: { ...owned, name: 'big.pdf' } } }) };
    await Ui.go('/atc-media/media-a');
    await Ui.wait(`document.querySelector('#media-upload') !== null && !document.querySelector('.skeleton')`, 'uploader');
    await pick([['big.pdf', BIG]]);
    // A toast of an earlier scenario may still say the same: wait for the second completion itself.
    await Wait.until(() => completes === 2, 'the upload is completed after the resend', 15_000);
    await says('Uploaded: big.pdf');
    assert.deepEqual([0, 1, 2].map((i) => fx['media-a'].got('PUT', chunkPath(i)).length), [1, 2, 1]);
  }],
  ['media: a full storage stops the upload and the files after it', async () => {
    fx['media-a'].over = { [`PUT ${chunkPath(0)}`]: () => ({ status: 507, body: { error: { code: 'STORAGE_FULL', message: 'full' } } }) };
    await Ui.go('/atc-media/media-a');
    await Ui.wait(`document.querySelector('#media-upload') !== null && !document.querySelector('.skeleton')`, 'uploader');
    await pick([['big.pdf', BIG], ['next.pdf', 100]]);
    await says('storage volume is nearly full');
    await says('1 more file(s) were not uploaded');
    await Wait.until(() => fx['media-a'].got('DELETE', uploadToken).length === 1, 'the session is aborted');
    assert.equal(fx['media-a'].got('PUT', chunkPath(0)).length, 1, 'a 507 is not retried');
    assert.equal(fx['media-a'].got('POST', '/complete').length, 0);
    assert.equal(fx['media-a'].got('PUT', '/v1/files').length, 0, 'the next file is not sent');
    for (const [width, height] of [[1280, 800], [375, 812]]) {
      await harness.viewport(width, height);
      await Wait.sleep(300);
      await Ui.layout(`full storage at ${width}`);
      await harness.screenshot(`screen-storage-full-${width}`);
    }
  }],
  ['payments: dead events are read and retried after a confirmation', () => requeues(fx['payments-a'], '/atc-payments/payments-a/dead-events')],
  ['payments: the ledger lists entries and balances', async () => {
    await look('/atc-payments/payments-a/ledger', 'ledger');
    assert.match(await Ui.main(), /Dispute/);
  }],
  ['payments: anonymizing a customer asks for its id and reports what is left', async () => {
    const path = `/atc-payments/payments-a/customers/${customer.id}`;
    await look(path, 'customer');
    await asksFirst({ path, names: 'anonymized', open: async () => {
      await Ui.click(Ui.el('header button', 'Anonymize'));
      await Ui.type('#confirm-word', customer.id);
    } });
    await says('2 payment(s) still carry personal data');
    assert.equal(fx['payments-a'].got('POST', '/anonymize').length, 1);
  }],
  ['payments: a reconciliation lists orphaned intents and the steps that failed', async () => {
    await look('/atc-payments/payments-a', 'reconcile', async () => {
      await Ui.click(Ui.el('header button', 'Reconcil'));
      await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
      await says('Stripe holds money for these');
      assert.doesNotMatch(String(await Ui.js(`document.querySelector('[role=dialog]').innerText`)), /Everything matches/);
    });
  }],
  ['instance switch: the previous instance\'s rows never show under the new one', async () => {
    fx['flags-b'].over = { 'GET /v1/flags': () => ({ delay: 2500, body: page([flag('beta')]) }) };
    await Ui.go('/atc-flags/flags-a');
    await Ui.wait(`document.querySelector('main').innerText.includes('alpha')`, 'rows of A');
    await Ui.switchTo('flags-b');
    await Wait.sleep(500);
    assert.doesNotMatch(await Ui.main(), /\balpha\b/, 'A\'s flag is listed under B');
  }],
  ['instance switch: an answer that arrives late from the old instance does not move the user', async () => {
    fx['flags-a'].over = { 'POST /v1/flags': () => ({ delay: 1200, body: { flag: flag('made-in-a') } }) };
    await Ui.go('/atc-flags/flags-b');
    await Ui.wait(`document.querySelector('main').innerText.includes('beta')`, 'rows of B');
    await Ui.switchTo('flags-a');
    await Ui.click(Ui.el('header button', 'Create flag'));
    await Ui.type('#ff-key', 'made-in-a');
    await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
    await Wait.sleep(200);
    await Ui.js('history.back()');
    await Ui.wait(`location.pathname === '/atc-flags/flags-b'`, 'back on B');
    await Wait.sleep(1800);
    assert.equal(await Ui.js('location.pathname'), '/atc-flags/flags-b');
    assert.equal(fx['flags-b'].got('POST', '/v1/flags').length, 0);
  }],
  ['instance switch: a multi-step change started on the old instance stays there', async () => {
    fx['media-a'].over = { 'PUT /v1/files': () => ({ delay: 1000, body: { file } }) };
    await Ui.go('/atc-media/media-a');
    await Ui.wait(`document.querySelector('#media-upload') !== null && !document.querySelector('.skeleton')`, 'media A');
    await Ui.js(`(() => { const input = document.querySelector('#media-upload'); const data = new DataTransfer(); for (const n of ['one.txt', 'two.txt']) data.items.add(new File(['x'], n, { type: 'text/plain' })); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await Wait.sleep(200);
    await Ui.switchTo('media-b');
    await Wait.until(() => fx['media-a'].got('PUT', '/v1/files').length + fx['media-b'].got('PUT', '/v1/files').length === 2, 'both uploads', 6000);
    assert.equal(fx['media-b'].got('PUT', '/v1/files').length, 0, 'the second file was uploaded to the other instance');
  }],
  ['lists: load more keeps the search filter', async () => {
    await Ui.go('/atc-auth/auth-a?q=ann');
    await Ui.click(Ui.el('main button', 'Load more'));
    await Wait.until(() => fx['auth-a'].got('GET', 'cursor=c1').length === 1, 'second page');
    assert.match(fx['auth-a'].got('GET', 'cursor=c1')[0].url, /[?&]q=ann/);
  }],
  ['lists: a slow older answer does not replace a newer one', async () => {
    fx['flags-a'].over = { 'GET /v1/flags': (url) => (url.searchParams.get('archived') === 'true' ? { delay: 1500, body: page([flag('gone-old')]) } : { body: page([flag('alpha')]) }) };
    await Ui.go('/atc-flags/flags-a');
    await Ui.wait(`document.querySelector('main').innerText.includes('alpha')`, 'first load');
    await Ui.click(Ui.el('.seg button', 'Archived'));
    await Wait.sleep(500);
    await Ui.click(Ui.el('.seg button', 'Active'));
    await Wait.sleep(2000);
    assert.doesNotMatch(await Ui.main(), /gone-old/);
  }],
  ['lists: a late next page is not appended to a newer filter', async () => {
    fx['flags-a'].over = { 'GET /v1/flags': (url) => (url.searchParams.get('cursor') ? { delay: 1500, body: page([flag('page-two')]) } : url.searchParams.get('stale') ? { body: page([flag('rusty')]) } : { body: page([flag('alpha')], 'c1') }) };
    await Ui.go('/atc-flags/flags-a');
    await Ui.click(Ui.el('main button', 'Load more'));
    await Wait.sleep(200);
    await Ui.click(Ui.el('.seg button', 'Stale'));
    await Wait.sleep(2200);
    const text = await Ui.main();
    assert.match(text, /rusty/);
    assert.doesNotMatch(text, /page-two/);
  }],
  ['flags: a protected environment says a change request was opened, not that the flag is on', async () => {
    fx['flags-a'].over = { 'PATCH /v1/flags/alpha/envs/prod': () => ({ status: 202, body: { change: { id: 'chg_1', key: 'alpha', env: 'prod', status: 'pending' } } }) };
    await Ui.go('/atc-flags/flags-a');
    await Ui.click(`document.querySelector('button[aria-label="alpha · prod"]')`);
    await Ui.confirmIfAsked();
    await Ui.wait(`document.querySelector('.toast') !== null`, 'a toast');
    assert.match(/** @type {string} */ (await Ui.js(`document.querySelector('.toasts').innerText`)), /waits for approval/);
    assert.equal(await Ui.js(`document.querySelector('button[aria-label="alpha · prod"]')?.getAttribute('aria-checked') ?? 'gone'`), 'false');
  }],
  ['dialogs: only the top one answers Escape and Tab, and focus returns to its opener', async () => {
    await Ui.go('/atc-flags/flags-a');
    await Ui.click(Ui.el('header button', 'Create flag'));
    await Ui.click(`document.querySelector('#ff-key')`);
    await Ui.key('k', 2);
    await Ui.wait(`document.querySelectorAll('[role=dialog]').length === 2`, 'search over the form');
    await Ui.wait(`document.querySelectorAll('.results a').length === 12`, 'the services are listed');
    assert.equal(await Ui.js(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1); const r = d.getBoundingClientRect(); return d.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 20)); })()`), true, 'the newest dialog is on top');
    for (let i = 0; i < 12; i++) {
      await Ui.key('Tab');
      assert.equal(await Ui.js(`[...document.querySelectorAll('[role=dialog]')].sort((a, b) => a.parentElement.style.zIndex - b.parentElement.style.zIndex).at(-1).contains(document.activeElement)`), true, `Tab ${i + 1} left the top dialog`);
    }
    await Ui.key('Escape');
    assert.equal((await Ui.dialogs()).length, 1, 'Escape closed more than the top dialog');
    assert.equal(await Ui.js(`document.activeElement?.id`), 'ff-key');
    assert.equal(await Ui.js(`document.body.style.overflow`), 'hidden', 'the page stays locked behind the remaining dialog');
    await Ui.key('Escape');
    assert.equal((await Ui.dialogs()).length, 0);
    assert.equal(await Ui.js(`document.body.style.overflow`), '');
  }],
  ['confirm: making a file public', () => asksFirst({ path: '/atc-media/media-a/files/f1', names: 'logo.png', open: () => Ui.click(Ui.el('header button', 'Public')) })],
  ['confirm: a flag environment switch on the flag page', () => asksFirst({ path: '/atc-flags/flags-a/flags/alpha', names: 'alpha', open: () => Ui.click(`document.querySelector('button[aria-label^="prod "]')`) })],
  ['confirm: a flag environment switch in the list', () => asksFirst({ path: '/atc-flags/flags-a', names: 'alpha', open: () => Ui.click(`document.querySelector('button[aria-label="alpha · prod"]')`) })],
  ['confirm: copying one flag environment over another', () => asksFirst({ path: '/atc-flags/flags-a/flags/alpha', names: 'staging', open: () => Ui.type('#prod-copy', 'staging', 'change') })],
  ['confirm: pausing a queue', () => asksFirst({ path: '/atc-queue/queue-a/queues/emails', names: 'emails', open: async () => { await Ui.rowMenu(); await Ui.item('Pause'); } })],
  ['confirm: pausing a monitor', () => asksFirst({ path: '/atc-status/status-a/monitors/shop', names: 'Shop health', open: async () => { await Ui.rowMenu(); await Ui.item('Pause'); } })],
  ['confirm: pausing an export schedule', () => asksFirst({ path: '/atc-export/export-a/schedules', names: 'Nightly users', open: async () => { await Ui.click(`document.querySelector('tbody [aria-haspopup=menu]')`); await Ui.item('Pause'); } })],
  ['confirm: disabling a job from the list', () => asksFirst({ path: '/atc-scheduler/scheduler-a', names: 'nightly', open: () => Ui.click(`document.querySelector('button[aria-label^="nightly "]')`) })],
  ['confirm: setting another admin\'s password', () => asksFirst({ path: '/admins', names: 'viewer', open: async () => {
    await Ui.click(`[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('viewer'))?.querySelector('[aria-haspopup=menu]')`);
    await Ui.item('Set password');
    await Ui.type('#rp', 'AnotherHorseBattery2!');
    await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
  } })],
  ['confirm: publishing an incident update to subscribers', () => asksFirst({ path: '/atc-status/status-a/monitors/shop', names: 'Shop health', open: async () => {
    await Ui.click(`document.querySelector('tbody [aria-haspopup=menu]')`);
    await Ui.item('update');
    await Ui.type('[role=dialog] textarea', 'We are looking into it.');
    await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
  } })],
  ['confirm: reconciliation that repairs records', () => asksFirst({ path: '/atc-payments/payments-a', names: 'repair', open: async () => {
    await Ui.click(Ui.el('header button', 'Reconcil'));
    await Ui.click(`document.querySelector('#rc-repair')`);
    await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
  } })],
  ['confirm: sending a password reset e-mail', () => asksFirst({ path: '/atc-auth/auth-a/users/u1', names: 'ann@example.com', open: async () => { await Ui.rowMenu(); await Ui.item('password reset'); } })],
  ['confirm: turning typo tolerance off', () => asksFirst({ path: '/atc-search/search-a/indexes/products', names: 'products', open: () => Ui.click(`document.querySelector('button[aria-label="Typo tolerance"]')`) })],
  ['phone: every action in the app bar menu has a visible label', async () => {
    await harness.viewport(375, 812);
    for (const path of ['/atc-media/media-a/files/f1', '/atc-flags/flags-a', '/atc-flags/flags-a/flags/alpha', '/atc-queue/queue-a/queues/emails', '/atc-status/status-a/monitors/shop', '/atc-export/export-a/schedules', '/atc-media/media-a', '/atc-payments/payments-a']) {
      await Ui.go(path);
      await Ui.wait(`document.querySelector('header [aria-haspopup=menu]') !== null && !document.querySelector('.skeleton')`, `loaded ${path}`);
      await Ui.layout(path);
      await Ui.rowMenu();
      await Wait.sleep(200);
      const silent = await Ui.js(`[...document.querySelectorAll('[role=menu] button, [role=menu] a')].filter((b) => !b.matches('.helptip-btn') && !b.innerText.trim()).map((b) => b.getAttribute('aria-label') || b.outerHTML.slice(0, 80))`);
      assert.deepEqual(silent, [], `${path}: icon-only actions in the menu`);
      await Ui.layout(`${path} with its menu open`);
      await harness.screenshot(`menu-${path.replaceAll('/', '_')}-375`);
    }
  }],
  ['probe: reports an open menu that leaves the viewport', async () => {
    await Ui.go('/atc-flags/flags-a');
    await Ui.wait(`document.querySelector('header [aria-haspopup=menu], header .page-actions') !== null`, 'page');
    await Ui.js(`(() => { const m = document.createElement('div'); m.id = 'broken-menu'; m.setAttribute('role', 'menu'); m.style.cssText = 'position:fixed;top:40px;left:-60px;width:220px;height:100px'; document.body.append(m); })()`);
    const report = /** @type {any} */ (await Ui.js(`(${probe.toString()})()`));
    assert.deepEqual(report.menus?.map((/** @type {any} */ m) => [m.side, m.over]), [['left', 60]]);
    await Ui.js(`document.querySelector('#broken-menu').style.left = 'calc(100vw - 100px)'`);
    assert.equal((/** @type {any} */ (await Ui.js(`(${probe.toString()})()`))).menus[0].side, 'right');
  }],
  ['confirm: turning two-factor sign-in off', async () => {
    await Ui.go('/account');
    const secret = /** @type {any} */ (await Ui.js(`fetch('/api/me/totp/start', { method: 'POST', headers: { 'x-console-request': '1' } }).then((r) => r.json())`)).secret;
    const step = Math.floor(Date.now() / 30_000);
    await Ui.js(`fetch('/api/me/totp/confirm', { method: 'POST', headers: { 'content-type': 'application/json', 'x-console-request': '1' }, body: JSON.stringify({ code: '${Totp.code(secret, step)}' }) }).then((r) => r.status)`);
    Ui.writes.length = 0;
    await asksFirst({ path: '/account', names: 'admin', open: async () => {
      await Ui.click(Ui.el('main button', 'Disable'));
      await Ui.type('#dp', BrowserHarness.PASSWORD);
      await Ui.type('#dc', Totp.code(secret, step + 1));
      usedTotpStep = step + 1;
      await Ui.click(`document.querySelector('[role=dialog] .dialog-foot button:last-child')`);
    } });
  }],
  // Last: it signs the browser out.
  ['login: leaving the second-factor step needs no confirmation and drops the half-finished sign-in', async () => {
    await Ui.go('/account');
    const secret = /** @type {any} */ (await Ui.js(`fetch('/api/me/totp/start', { method: 'POST', headers: { 'x-console-request': '1' } }).then((r) => r.json())`)).secret;
    // The console refuses a time step it has already accepted, and the scenario above that turns the
    // factor off used the current one and the next: wait until both are in the past.
    await Wait.until(() => Math.floor(Date.now() / 30_000) > usedTotpStep, 'a fresh TOTP step', 70_000);
    const enabled = await Ui.js(`fetch('/api/me/totp/confirm', { method: 'POST', headers: { 'content-type': 'application/json', 'x-console-request': '1' }, body: JSON.stringify({ code: '${Totp.code(secret, Math.floor(Date.now() / 30_000))}' }) }).then((r) => r.status)`);
    assert.equal(enabled, 204, 'the second factor is on');
    await harness.cdp.send('Network.clearBrowserCookies');
    await Ui.go('/login');
    await Ui.type('#username', 'admin');
    await Ui.type('#password', BrowserHarness.PASSWORD);
    await Ui.click(`document.querySelector('form button[type=submit]')`);
    await Ui.wait(`document.querySelector('#code') !== null`, 'the second factor step');
    for (const [width, height] of [[375, 812], [1280, 800]]) {
      await harness.viewport(width, height);
      await Ui.layout(`the second step at ${width}`);
      await harness.screenshot(`login-second-step-${width}`);
    }
    // The server cannot be reached: the form says so, as for a failed sign-in.
    await harness.cdp.send('Network.setBlockedURLs', { urls: ['*/api/session/logout'] });
    await Ui.click(Ui.el('form button', 'Use another account'));
    await Ui.wait(`document.querySelector('form [role=alert]')?.textContent.includes('could not be reached')`, 'the failure is shown');
    assert.deepEqual(await Ui.js(`[document.querySelector('#username').value, document.querySelector('#password').value]`), ['', ''], 'nothing of the previous account is left in the form');
    for (const [width, height] of [[1280, 800], [375, 812]]) {
      await harness.viewport(width, height);
      await Ui.layout(`leaving the second step fails at ${width}`);
      await harness.screenshot(`login-abandon-failed-${width}`);
    }
    await harness.viewport(1280, 800);
    await harness.cdp.send('Network.setBlockedURLs', { urls: [] });
    // Nothing was dropped on the server, so the step is still there; leaving it now works.
    await Ui.go('/login');
    await Ui.wait(`document.querySelector('#code') !== null`, 'the second factor step again');
    await Ui.click(Ui.el('form button', 'Use another account'));
    await Ui.wait(`document.querySelector('#username') !== null`, 'back at the sign-in form');
    assert.equal(await Ui.js(`document.querySelector('form [role=alert]')`), null);
    assert.equal((await Ui.dialogs()).length, 0);
    const state = /** @type {any} */ (await Ui.js(`fetch('/api/session').then((r) => r.json())`));
    assert.equal(state.totpPending, false);
    assert.equal(state.admin, null);
  }],
];

const failed = [];
try {
  for (const f of fixtures) await f.listen();
  await harness.startConsole(fixtures.map((f) => ({ id: f.id, type: f.type, label: f.id, url: `http://127.0.0.1:${f.port}`, apiKeyEnv: 'M7_SERVICE_KEY' })));
  await harness.startChrome();
  harness.cdp.on('Network.requestWillBeSent', ({ request }) => {
    const url = new URL(request.url);
    if (request.method !== 'GET' && url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/session') && !url.pathname.startsWith('/api/me/totp/start') && !url.pathname.endsWith('/search')) Ui.writes.push(`${request.method} ${url.pathname}`);
  });
  await harness.navigate('/login');
  await harness.login('admin');
  const only = process.env.UI_ONLY;
  for (const [name, run] of scenarios) {
    if (only && !name.includes(only)) continue;
    await harness.viewport(1280, 800);
    for (const f of fixtures) { f.over = {}; f.seen.length = 0; }
    const exceptions = harness.pageExceptions.length;
    Ui.writes.length = 0;
    try {
      await run();
      assert.deepEqual(harness.pageExceptions.slice(exceptions), [], 'uncaught page exception');
      console.log(`ok   ${name}`);
    } catch (error) {
      failed.push(name);
      await harness.screenshot(`failed-${failed.length}`).catch(() => {});
      console.log(harness.pageExceptions.slice(exceptions).join('\n').slice(0, 600), String(await Ui.main().catch(() => '')).slice(0, 300));
      console.log(`FAIL [${new Date().toISOString().slice(11, 19)}] ${name}\n     ${/** @type {Error} */ (error).message.split('\n').slice(0, 6).join('\n     ')}`);
    }
  }
} finally {
  await harness.stop();
  for (const f of fixtures) await f.close();
}
if (failed.length) {
  console.error(`${failed.length} console UI scenario(s) failed; evidence ${harness.artifacts}`);
  process.exitCode = 1;
} else console.log('console UI scenarios passed');
