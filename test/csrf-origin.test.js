import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { CSRF, signIn, testConsole } from './helpers.js';

// SvelteKit's own Origin check is off on purpose (vite.config.ts): the X-Console-Request header is the guard.
// Behind a TLS-terminating proxy the Origin a browser sends does not match the one the server derives.

/** @type {Awaited<ReturnType<typeof testConsole>>} */ let t;
before(async () => { t = await testConsole(); });
after(() => t.app.close());

/** A request a page of another site can send without a CORS preflight. */
const FOREIGN_FORM = { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' };

test('CSRF: a mutation without X-Console-Request is refused by the console, whatever its origin', async () => {
  const { cookie } = await signIn(t);
  const res = await t.app.inject({ method: 'POST', url: '/api/me/sessions/logout-others', headers: { cookie, ...FOREIGN_FORM }, payload: 'a=1' });
  assert.equal(res.statusCode, 403, res.body);
  assert.match(res.body, /missing x-console-request header/);
});

test('CSRF: with the header the request is served although Origin differs; SvelteKit does not check it', async () => {
  const { cookie } = await signIn(t);
  const res = await t.app.inject({ method: 'POST', url: '/api/me/sessions/logout-others', headers: { cookie, ...FOREIGN_FORM, ...CSRF }, payload: 'a=1' });
  assert.equal(res.statusCode, 200, res.body);
});
