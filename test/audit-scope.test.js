import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fakeUpstream } from './fake-upstream.js';
import { ADMIN_PASSWORD, CSRF, signIn, testConsole, testRuntime } from './helpers.js';

/** @type {Awaited<ReturnType<typeof testConsole>>} */
let t;
/** @type {Awaited<ReturnType<typeof fakeUpstream>>} */
let upstream;
before(async () => {
  upstream = await fakeUpstream();
  t = await testConsole({ urls: { audit: upstream.url, backup: upstream.url } });
});
after(async () => { await t.app.close(); upstream.close(); });

test('an account limited to a service sees every log entry made on that service', async () => {
  const boss = await signIn(t, { username: 'boss' });
  const writes = /** @type {[string, string, object?][]} */ ([
    ['GET', 'atc-audit/atc-audit/chain/verify'],
    ['POST', 'atc-audit/atc-audit/chain/acknowledgements', { seq: 1, reason: 'restored' }],
    ['GET', 'atc-audit/atc-audit/events/export'],
    ['POST', 'atc-backup/atc-backup/import', {}],
    ['POST', 'atc-backup/atc-backup/reconcile', {}],
    ['POST', 'atc-backup/atc-backup/rekey'],
    ['PATCH', 'atc-audit/settings', { polling: { enabled: true, intervalSec: 30 } }],
  ]);
  for (const [method, path, payload] of writes) {
    const res = await t.app.inject({ method, url: `/api/services/${path}`, headers: { cookie: boss.cookie, ...CSRF }, payload });
    assert.ok(res.statusCode < 300, `${path}: ${res.statusCode} ${res.body}`);
  }
  await t.adminService.create({ username: 'scoped', name: 'S', password: ADMIN_PASSWORD, role: 'viewer', services: ['atc-audit', 'atc-backup'] }, null, { ip: null, userAgent: null });
  const { cookie } = await signIn(t, { username: 'scoped' });
  const actions = (await t.app.inject({ url: '/api/audit?limit=100', headers: { cookie } })).json().items.map((/** @type {any} */ e) => e.action);
  for (const action of ['atc-audit.chain.verify', 'atc-audit.chain.acknowledge', 'atc-audit.events.export', 'atc-backup.backups.import', 'atc-backup.copies.reconcile', 'atc-backup.keys.rekey', 'service.settings.update']) {
    assert.ok(actions.includes(action), `${action} in ${actions}`);
  }
});

test('a log filter with an underscore, a percent sign or a backslash matches those characters', async () => {
  const t = await testRuntime();
  for (const action of ['admin.password_reset', 'admin.passwordXreset', 'odd.100%', 'odd.100x', 'odd.a\\b']) t.audit.record({ action });
  const found = (/** @type {string} */ action) => t.audit.list({ limit: 10, action }).map((r) => r.action);
  assert.deepEqual(found('admin.password_reset'), ['admin.password_reset']);
  assert.deepEqual(found('admin.password_'), ['admin.password_reset']);
  assert.deepEqual(found('odd.100%'), ['odd.100%']);
  assert.deepEqual(found('odd.a\\'), ['odd.a\\b']);
  t.close();
});
