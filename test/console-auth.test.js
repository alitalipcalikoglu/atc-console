import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Totp } from '../src/crypto/totp.js';
import { ConsoleAuth } from '../src/domain/console-auth.js';
import { ConsoleError } from '../src/domain/errors.js';
import { ADMIN_PASSWORD, testRuntime } from './helpers.js';

const ctx = { ip: '203.0.113.9', userAgent: 'test' };
/** @param {Promise<unknown>} p @param {string} code */
const rejectsWith = (p, code) => assert.rejects(p, (e) => e instanceof ConsoleError && e.code === code ? true : (console.error(e), false));

test('login, session resolution, idle and absolute expiry, logout', async () => {
  const t = await testRuntime({ env: { CONSOLE_SESSION_TTL_MIN: '60', CONSOLE_SESSION_IDLE_MIN: '10' } });
  await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  await rejectsWith(t.auth.login({ username: 'a', password: 'wrong password!!' }, ctx), 'INVALID_CREDENTIALS');
  await rejectsWith(t.auth.login({ username: 'nobody', password: ADMIN_PASSWORD }, ctx), 'INVALID_CREDENTIALS');
  const { token, totpRequired } = await t.auth.login({ username: 'A', password: ADMIN_PASSWORD }, ctx);
  assert.equal(totpRequired, false);
  const resolved = t.auth.resolve(token);
  assert.equal(resolved?.admin.username, 'a');
  assert.equal(t.auth.resolve('nope'), null);
  assert.equal(t.auth.resolve(undefined), null);

  t.clock.now += 9 * 60_000;
  assert.ok(t.auth.resolve(token), 'still within idle window');
  t.clock.now += 11 * 60_000;
  assert.equal(t.auth.resolve(token), null, 'idle timeout');

  const second = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  for (let i = 0; i < 6; i++) { t.clock.now += 9 * 60_000; assert.ok(t.auth.resolve(second.token), `keep-alive ${i}`); }
  t.clock.now += 9 * 60_000;
  assert.equal(t.auth.resolve(second.token), null, 'absolute 60 min ttl reached at 63 min');

  const third = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  const r = /** @type {NonNullable<ReturnType<typeof t.auth.resolve>>} */ (t.auth.resolve(third.token));
  t.auth.logout(r.session, r.admin, ctx);
  assert.equal(t.auth.resolve(third.token), null);
  const types = t.audit.list({ limit: 20 }).map((e) => e.action);
  assert.ok(types.includes('logout') && types.includes('login.succeeded') && types.includes('login.failed'));
});

test('lockout after repeated failures, disabled accounts refused', async () => {
  const t = await testRuntime({ env: { CONSOLE_LOGIN_MAX_FAILURES: '3', CONSOLE_LOGIN_LOCKOUT_MIN: '15' } });
  const a = await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  for (let i = 0; i < 3; i++) await rejectsWith(t.auth.login({ username: 'a', password: 'wrong password!!' }, ctx), 'INVALID_CREDENTIALS');
  const locked = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx).catch((e) => e);
  assert.equal(locked.code, 'ACCOUNT_LOCKED');
  assert.ok(locked.details.retryAfterSec <= 900);
  t.clock.now += 15 * 60_000 + 1;
  await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  await t.adminService.create({ username: 'b', name: 'B', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  const actor = /** @type {any} */ (t.admins.byUsername('b'));
  t.adminService.update(a.id, { status: 'disabled' }, actor, ctx);
  await rejectsWith(t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx), 'ACCOUNT_DISABLED');
});

test('TOTP enrolment, second step, replay refusal, disable', async () => {
  const t = await testRuntime();
  await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  let admin = /** @type {any} */ (t.admins.byUsername('a'));
  const { secret, uri } = t.auth.startTotp(admin);
  assert.match(uri, /^otpauth:\/\/totp\/test%20console%3Aa\?secret=/);
  assert.equal(t.auth.resolve((await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx)).token)?.admin.username, 'a', 'not enforced before confirmation');
  assert.throws(() => t.auth.confirmTotp(admin, '000000', ctx), (e) => e instanceof ConsoleError && e.code === 'INVALID_TOTP');
  const step = Math.floor(t.clock.now / 1000 / 30);
  t.auth.confirmTotp(admin, Totp.code(secret, step), ctx);
  admin = t.admins.byId(admin.id);
  assert.ok(admin.totp_enabled_at);

  const login = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  assert.equal(login.totpRequired, true);
  const pending = /** @type {NonNullable<ReturnType<typeof t.auth.resolve>>} */ (t.auth.resolve(login.token));
  assert.equal(pending.session.totp_pending, 1);
  assert.equal(pending.session.expires_at - pending.session.created_at, ConsoleAuth.PENDING_TOTP_TTL_MS, 'a half-finished sign-in lives five minutes, not the whole session lifetime');
  t.clock.now += 60_000;
  const step2 = Math.floor(t.clock.now / 1000 / 30);
  assert.throws(() => t.auth.completeTotp(pending.session, '123456', ctx), (e) => e instanceof ConsoleError && e.code === 'INVALID_TOTP');
  t.auth.completeTotp(pending.session, Totp.code(secret, step2), ctx);
  const completed = /** @type {NonNullable<ReturnType<typeof t.auth.resolve>>} */ (t.auth.resolve(login.token));
  assert.equal(completed.session.totp_pending, 0);
  assert.equal(completed.session.expires_at, t.clock.now + t.config.sessionTtlMin * 60_000, 'the full lifetime starts when the code is accepted');
  const stale = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  t.clock.now += ConsoleAuth.PENDING_TOTP_TTL_MS + 1;
  assert.equal(t.auth.resolve(stale.token), null, 'a pending session that was never completed is gone after five minutes');
  t.clock.now -= ConsoleAuth.PENDING_TOTP_TTL_MS + 1;

  const login2 = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  const pending2 = /** @type {NonNullable<ReturnType<typeof t.auth.resolve>>} */ (t.auth.resolve(login2.token));
  assert.throws(() => t.auth.completeTotp(pending2.session, Totp.code(secret, step2), ctx), (e) => e instanceof ConsoleError && e.code === 'INVALID_TOTP', 'same code cannot be replayed');

  await rejectsWith(t.auth.disableTotp(admin, { password: 'wrong password!!', code: Totp.code(secret, step2 + 1) }, ctx), 'INVALID_CREDENTIALS');
  await rejectsWith(t.auth.disableTotp(admin, { password: ADMIN_PASSWORD, code: Totp.code(secret, step2) }, ctx), 'INVALID_TOTP'); // the code that just completed the sign-in cannot also turn the factor off
  assert.ok(t.admins.byId(admin.id)?.totp_secret, 'still enabled');
  t.clock.now += 30_000;
  await t.auth.disableTotp(admin, { password: ADMIN_PASSWORD, code: Totp.code(secret, Math.floor(t.clock.now / 1000 / 30)) }, ctx);
  assert.equal(t.admins.byId(admin.id)?.totp_secret, null);
  assert.equal((await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx)).totpRequired, false);
});

test('password change keeps the current session and drops the others; policy enforced', async () => {
  const t = await testRuntime();
  await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  const s1 = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  const s2 = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  const r1 = /** @type {NonNullable<ReturnType<typeof t.auth.resolve>>} */ (t.auth.resolve(s1.token));
  assert.equal(t.auth.listSessions(r1.admin, r1.session).length, 2);
  await rejectsWith(t.auth.changePassword(r1.admin, r1.session, { currentPassword: 'nope nope nope!', newPassword: 'another very long one' }, ctx), 'INVALID_CREDENTIALS');
  await rejectsWith(t.auth.changePassword(r1.admin, r1.session, { currentPassword: ADMIN_PASSWORD, newPassword: '' }, ctx), 'WEAK_PASSWORD');
  await rejectsWith(t.auth.changePassword(r1.admin, r1.session, { currentPassword: ADMIN_PASSWORD, newPassword: 'x'.repeat(257) }, ctx), 'WEAK_PASSWORD');
  for (const ok of ['a', 'aaaa', 'a'.repeat(256)]) assert.doesNotThrow(() => ConsoleAuth.assertPassword(ok), 'only empty or over 256 characters is refused');
  await t.auth.changePassword(r1.admin, r1.session, { currentPassword: ADMIN_PASSWORD, newPassword: 'another very long one' }, ctx);
  assert.ok(t.auth.resolve(s1.token));
  assert.equal(t.auth.resolve(s2.token), null);
  await t.auth.login({ username: 'a', password: 'another very long one' }, ctx);
});

test('AdminService protects the last active administrator and self-demotion', async () => {
  const t = await testRuntime();
  const root = await t.adminService.create({ username: 'root', name: 'Root', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  const actor = /** @type {any} */ (t.admins.byId(root.id));
  await rejectsWith(t.adminService.create({ username: 'root', name: 'Dup', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx), 'USERNAME_TAKEN');
  await rejectsWith(t.adminService.create({ username: 'not a username!', name: 'x', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx), 'INVALID_ARGUMENT');
  await rejectsWith(t.adminService.create({ username: 'ROOT ', name: 'Dup', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx), 'USERNAME_TAKEN');
  await rejectsWith(t.adminService.create({ username: '.dot', name: 'x', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx), 'INVALID_ARGUMENT');
  assert.equal((await t.adminService.create({ username: ' Ops.Team_1 ', name: '', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx)).name, 'ops.team_1', 'normalized username is the default name');
  const v = await t.adminService.create({ username: 'v', name: 'V', password: ADMIN_PASSWORD, role: 'viewer' }, actor, ctx);
  assert.throws(() => t.adminService.update(root.id, { role: 'viewer' }, actor, ctx), (e) => e instanceof ConsoleError && (e.code === 'LAST_ADMIN' || e.code === 'CONFLICT'));
  assert.throws(() => t.adminService.remove(root.id, actor, ctx), (e) => e instanceof ConsoleError && e.code === 'CONFLICT');
  t.adminService.update(v.id, { role: 'admin', name: 'Vee' }, actor, ctx);
  assert.equal(t.admins.byId(v.id)?.role, 'admin');
  assert.equal(t.admins.byId(v.id)?.name, 'Vee');
  const vActor = /** @type {any} */ (t.admins.byId(v.id));
  t.adminService.update(root.id, { role: 'viewer' }, vActor, ctx);
  assert.throws(() => t.adminService.update(v.id, { status: 'disabled' }, vActor, ctx), (e) => e instanceof ConsoleError && (e.code === 'CONFLICT' || e.code === 'LAST_ADMIN'));
  await t.adminService.resetPassword(root.id, 'reset to something long', vActor, ctx);
  await t.auth.login({ username: 'root', password: 'reset to something long' }, ctx);
  t.adminService.remove(root.id, vActor, ctx);
  assert.equal(t.admins.byId(root.id), undefined);
  assert.ok(t.audit.list({ limit: 50, action: 'admin.' }).length >= 5);
});

test('re-checking your own password (change password, turn two-factor off) shares the sign-in lockout', async () => {
  const t = await testRuntime({ env: { CONSOLE_LOGIN_MAX_FAILURES: '3', CONSOLE_LOGIN_LOCKOUT_MIN: '15' } });
  await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  const admin = /** @type {any} */ (t.admins.byUsername('a'));
  const login = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  const session = /** @type {any} */ (t.auth.resolve(login.token)).session;
  const change = (/** @type {string} */ pw) => t.auth.changePassword(admin, session, { currentPassword: pw, newPassword: 'another long password' }, ctx);
  for (let i = 0; i < 3; i++) await rejectsWith(change('wrong password!!'), 'INVALID_CREDENTIALS');
  await rejectsWith(change(ADMIN_PASSWORD), 'ACCOUNT_LOCKED');
  await rejectsWith(t.auth.disableTotp(admin, { password: ADMIN_PASSWORD, code: '123456' }, ctx), 'ACCOUNT_LOCKED');
  await rejectsWith(t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx), 'ACCOUNT_LOCKED');
  assert.ok(t.audit.list({ limit: 20 }).some((e) => e.action === 'password.change_failed'), 'failures are recorded');
});

/** @param {Record<string, string>} [env] An account with a second factor, and a way to open half-finished sign-ins. */
async function withTotp(env) {
  const t = await testRuntime({ env: { CONSOLE_LOGIN_MAX_FAILURES: '3', CONSOLE_LOGIN_LOCKOUT_MIN: '2', ...env } });
  await t.adminService.create({ username: 'a', name: 'A', password: ADMIN_PASSWORD, role: 'admin' }, null, ctx);
  const admin = /** @type {any} */ (t.admins.byUsername('a'));
  const { secret } = t.auth.startTotp(admin);
  const code = () => Totp.code(secret, Math.floor(t.clock.now / 1000 / 30));
  t.auth.confirmTotp(admin, code(), ctx);
  t.clock.now += 60_000;
  const pending = async () => /** @type {any} */ (t.auth.resolve((await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx)).token)).session;
  const refused = (/** @type {any} */ session, /** @type {string} */ c, /** @type {string} */ expected) => assert.throws(() => t.auth.completeTotp(session, c, ctx), (e) => e instanceof ConsoleError && e.code === expected);
  return { t, admin, code, pending, refused };
}

test('second step: wrong codes count on the account across sessions, and the lockout ends every half-finished sign-in', async () => {
  const { t, admin, code, pending, refused } = await withTotp();
  const done = await t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  t.auth.completeTotp(/** @type {any} */ (t.auth.resolve(done.token)).session, code(), ctx);
  t.clock.now += 30_000;
  const open = [await pending(), await pending(), await pending(), await pending()];
  refused(open[0], '000000', 'INVALID_TOTP');
  refused(open[1], '000000', 'INVALID_TOTP');
  refused(open[2], '000000', 'ACCOUNT_LOCKED');
  for (const s of open) assert.equal(t.sessions.byId(s.id), undefined, 'every pending session ended, not only the one that hit the limit');
  refused(open[3], code(), 'UNAUTHENTICATED');
  assert.ok(t.auth.resolve(done.token), 'a finished sign-in stays');
  // A caller that resolved its session before the lockout must not clear the lockout with a right code later.
  assert.ok(Number(t.admins.byId(admin.id)?.locked_until) > t.clock.now);
});

test('second step: a locked account is refused even with the right code, and nothing resets the count', async () => {
  const { t, admin, code, pending, refused } = await withTotp();
  const session = await pending();
  t.admins.recordLoginFailure(admin.id, { maxFailures: 1, lockoutMs: 120_000, now: t.clock.now });
  refused(session, code(), 'ACCOUNT_LOCKED');
  assert.equal(t.sessions.byId(session.id)?.totp_pending, 1);
  assert.equal(t.audit.list({ limit: 1 })[0].meta, JSON.stringify({ reason: 'locked' }));
  t.clock.now += 121_000;
  t.auth.completeTotp(session, code(), ctx);
  assert.equal(t.sessions.byId(session.id)?.totp_pending, 0, 'after the lockout the same sign-in can finish');
});

test('second step: wrong passwords that lock the account end its half-finished sign-ins too', async () => {
  const { t, pending } = await withTotp();
  const session = await pending();
  for (let i = 0; i < 3; i++) await rejectsWith(t.auth.login({ username: 'a', password: 'wrong password!!' }, ctx), 'INVALID_CREDENTIALS');
  assert.equal(t.sessions.byId(session.id), undefined);
});

test('sign-in: a lockout reached or a password changed while the password was being hashed counts', async () => {
  const { t, admin } = await withTotp();
  const guesses = await Promise.allSettled(Array.from({ length: 8 }, () => t.auth.login({ username: 'a', password: 'wrong password!!' }, ctx)));
  const codes = guesses.map((g) => (g.status === 'rejected' ? g.reason.code : 'ok')).sort();
  assert.deepEqual(codes, [...Array(5).fill('ACCOUNT_LOCKED'), ...Array(3).fill('INVALID_CREDENTIALS')], 'parallel guesses get no more tries than sequential ones');
  t.admins.recordLoginSuccess(admin.id, t.clock.now);
  const changed = await t.hasher.hash('a brand new password');
  const inFlight = t.auth.login({ username: 'a', password: ADMIN_PASSWORD }, ctx);
  t.admins.setPassword(admin.id, changed, t.clock.now);
  await rejectsWith(inFlight, 'INVALID_CREDENTIALS');
});
