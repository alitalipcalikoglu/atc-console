import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { CSRF, signIn, testConsole } from './helpers.js';

/** @type {Awaited<ReturnType<typeof testConsole>>} */ let t;
before(async () => { t = await testConsole({ env: { RATE_LIMIT_MAX: '3' } }); });
after(async () => { await t?.app.close(); });

test('anonymous callers get 401 before any body is read, parsed or size-checked', async () => {
  const cases = [
    { url: '/api/services/atc-flags/atc-flags/flags', payload: 'not json at all' },
    { url: '/api/me/password', payload: '{"broken' },
    { url: '/api/me/totp/confirm', payload: { code: 'x' } },
    { url: '/api/me/totp/disable', payload: { nope: true } },
    { url: '/api/admins', payload: { username: 'x' } },
  ];
  for (const c of cases) {
    const r = await t.app.inject({ method: 'POST', url: c.url, headers: { ...CSRF }, payload: c.payload });
    assert.equal(r.statusCode, 401, `${c.url}: ${r.body}`);
    assert.equal(r.json().error.code, 'UNAUTHENTICATED');
  }
  const huge = await t.app.inject({ method: 'POST', url: '/api/me/password', headers: { ...CSRF, 'content-type': 'application/json' }, payload: JSON.stringify({ pad: 'x'.repeat(70 * 1024) }) });
  assert.equal(huge.statusCode, 401, 'an oversize body is answered with 401, not 413, for an anonymous caller');
  const pending = await t.app.inject({ method: 'POST', url: '/api/session/totp', headers: { ...CSRF }, payload: 'garbage' });
  assert.equal(pending.statusCode, 401, pending.body);
});

test('signed-in callers still get the body validation they expect', async () => {
  const { cookie } = await signIn(t);
  const r = await t.app.inject({ method: 'POST', url: '/api/me/password', headers: { ...CSRF, cookie }, payload: '{"broken' });
  assert.equal(r.statusCode, 400, r.body);
});

test('two-factor confirm and disable are capped per account per minute', async () => {
  const { cookie } = await signIn(t, { username: 'enroller' });
  const statuses = [];
  for (let i = 0; i < 4; i += 1) {
    const r = await t.app.inject({ method: 'POST', url: '/api/me/totp/confirm', headers: { ...CSRF, cookie }, payload: { code: '000000' } });
    statuses.push(r.statusCode);
  }
  assert.deepEqual(statuses, [409, 409, 409, 429], 'three attempts answer on the merits (no enrolment in progress), the fourth is throttled');
  const other = await signIn(t, { username: 'someone-else' });
  const r = await t.app.inject({ method: 'POST', url: '/api/me/totp/confirm', headers: { ...CSRF, cookie: other.cookie }, payload: { code: '000000' } });
  assert.equal(r.statusCode, 409, 'the cap is per account, another admin is unaffected');
  const disable = [];
  for (let i = 0; i < 4; i += 1) {
    const d = await t.app.inject({ method: 'POST', url: '/api/me/totp/disable', headers: { ...CSRF, cookie }, payload: { password: 'wrong password here', code: '000000' } });
    disable.push(d.statusCode);
  }
  assert.equal(disable[3], 429, `disable is capped too: ${disable.join(',')}`);
});
