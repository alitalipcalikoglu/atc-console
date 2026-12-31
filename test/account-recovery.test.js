import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AdminCli } from '../scripts/admin.js';
import { ADMIN_PASSWORD, testRuntime } from './helpers.js';

const CTX = { ip: null, userAgent: null };

test('the command line resets the password of an account limited to some services', async () => {
  const t = await testRuntime();
  await t.adminService.create({ username: 'opsq', name: 'Q', password: ADMIN_PASSWORD, role: 'admin', services: ['atc-queue'] }, null, CTX);
  const answers = ['another long password', 'another long password'];
  const cli = new AdminCli({ admins: t.admins, service: t.adminService, out: () => {}, prompt: async () => /** @type {string} */ (answers.shift()) });
  assert.equal(await cli.run(['reset-password', 'opsq']), 0);
  await t.auth.login({ username: 'opsq', password: 'another long password' }, CTX);
  t.close();
});

test('after a lockout has run out the count starts again: one typo does not lock the account', async () => {
  const t = await testRuntime({ env: { CONSOLE_LOGIN_MAX_FAILURES: '3' } });
  await t.adminService.create({ username: 'root', name: 'R', password: ADMIN_PASSWORD, role: 'admin' }, null, CTX);
  const wrong = () => assert.rejects(t.auth.login({ username: 'root', password: 'nope' }, CTX));
  const row = () => /** @type {any} */ (t.admins.byUsername('root'));
  await wrong(); await wrong(); await wrong();
  assert.ok(row().locked_until > t.clock.now);
  await assert.rejects(t.auth.login({ username: 'root', password: ADMIN_PASSWORD }, CTX), { code: 'ACCOUNT_LOCKED' });
  t.clock.now = row().locked_until + 1;
  await wrong();
  assert.deepEqual([row().failed_logins, row().locked_until], [1, null]);
  await wrong();
  assert.equal(row().locked_until, null);
  await wrong();
  assert.ok(row().locked_until > t.clock.now, 'a full new run of failures locks again');
  t.close();
});

test('unlocking keeps the sign-in history, and a disabled admin can be made a viewer', async () => {
  const t = await testRuntime();
  await t.adminService.create({ username: 'root', name: 'R', password: ADMIN_PASSWORD, role: 'admin' }, null, CTX);
  await t.adminService.create({ username: 'new', name: 'N', password: ADMIN_PASSWORD, role: 'admin' }, null, CTX);
  const actor = /** @type {any} */ (t.admins.byUsername('root'));
  const id = /** @type {any} */ (t.admins.byUsername('new')).id;
  t.clock.now += 60_000;
  t.adminService.unlock(id, actor, CTX);
  const unlocked = /** @type {any} */ (t.admins.byId(id));
  assert.deepEqual([unlocked.last_login_at, unlocked.updated_at], [null, t.clock.now]);
  t.adminService.update(id, { status: 'disabled' }, actor, CTX);
  assert.equal(t.adminService.update(id, { role: 'viewer' }, actor, CTX).role, 'viewer', 'no active admin is lost');
  t.close();
});
