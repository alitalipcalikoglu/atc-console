import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { Api } from '../src/lib/client/api.js';
import { signIn, testConsole } from './helpers.js';

/** A service that rejects every request as unauthenticated: the console's key is wrong on its side. */
const fake = createServer((req, res) => {
  const p = (req.url ?? '').split('?')[0];
  if (p === '/health' || p === '/ready') return res.writeHead(200).end('{"status":"ok"}');
  if (p === '/v1/flags') return res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'invalid api key' } }));
  if (p === '/v1/history') return res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'INVALID_API_KEY', message: 'bad key' } }));
  if (p === '/v1/stats') return res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'PROTECTED_ENV', message: 'prod is protected' } }));
  if (p === '/v1/segments') return res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'ACTOR_REQUIRED', message: 'this key acts for people' } }));
  return res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'actor not allowed' } }));
});

/** @type {Awaited<ReturnType<typeof testConsole>>} */ let t;
/** @type {string} */ let cookie;
before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', () => r(null)));
  const url = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (fake.address()).port}`;
  t = await testConsole({ urls: { flags: url } });
  ({ cookie } = await signIn(t));
});
after(async () => { await t?.app.close(); fake.close(); });

test('a service rejecting the console key is reported as 502 UPSTREAM_AUTH and the admin stays signed in', async () => {
  const r401 = await t.app.inject({ url: '/api/services/atc-flags/atc-flags/flags', headers: { cookie } });
  assert.equal(r401.statusCode, 502, r401.body);
  const e = r401.json().error;
  assert.equal(e.code, 'UPSTREAM_AUTH');
  assert.equal(e.service, 'atc-flags');
  assert.equal(e.upstreamCode, 'UNAUTHORIZED');
  assert.match(e.message, /atc-flags rejected the console's credentials \(401\)/);

  const r403 = await t.app.inject({ url: '/api/services/atc-flags/atc-flags/environments', headers: { cookie } });
  assert.equal(r403.statusCode, 403, 'a generic FORBIDDEN is the service\'s decision about the actor and is relayed');
  assert.deepEqual([r403.json().error.code, r403.json().error.message, r403.json().error.service], ['FORBIDDEN', 'actor not allowed', 'atc-flags']);

  const badKey = await t.app.inject({ url: '/api/services/atc-flags/atc-flags/history', headers: { cookie } });
  assert.equal(badKey.statusCode, 502, badKey.body);
  assert.equal(badKey.json().error.code, 'UPSTREAM_AUTH');
  assert.equal(badKey.json().error.upstreamCode, 'INVALID_API_KEY');

  const domain = await t.app.inject({ url: '/api/services/atc-flags/atc-flags/stats', headers: { cookie } });
  assert.equal(domain.statusCode, 403, 'a 403 carrying the service\'s own domain code is the service\'s decision and is relayed');
  assert.equal(domain.json().error.code, 'PROTECTED_ENV');

  const me = await t.app.inject({ url: '/api/session', headers: { cookie } });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().admin.username, 'root', 'the console session is untouched');
});

test('a service that wants a signed person: the refusal keeps its code and service', async () => {
  const res = await t.app.inject({ url: '/api/services/atc-flags/atc-flags/segments', headers: { cookie } });
  assert.deepEqual([res.statusCode, res.json().error.code, res.json().error.service], [400, 'ACTOR_REQUIRED', 'atc-flags']);
});

test('client: only the console\'s own session codes trigger onUnauthenticated', async () => {
  /** @type {string[]} */ const seen = [];
  const api = new Api({ onUnauthenticated: (code) => seen.push(code) });
  const realFetch = globalThis.fetch;
  /** @param {number} status @param {object} error */
  const respond = (status, error) => async () => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });
  try {
    globalThis.fetch = /** @type {any} */ (respond(401, { code: 'UNAUTHORIZED', message: 'relayed by a service' }));
    await assert.rejects(api.get('/services/x/atc-flags/flags'), { status: 401, code: 'UNAUTHORIZED' });
    globalThis.fetch = /** @type {any} */ (respond(502, { code: 'UPSTREAM_AUTH', message: 'bad key' }));
    await assert.rejects(api.get('/services/x/atc-flags/flags'), { status: 502, code: 'UPSTREAM_AUTH' });
    assert.deepEqual(seen, [], 'neither a relayed 401 nor an upstream auth failure signs the admin out');
    globalThis.fetch = /** @type {any} */ (respond(401, { code: 'UNAUTHENTICATED', message: 'sign in' }));
    await assert.rejects(api.get('/session'), { code: 'UNAUTHENTICATED' });
    globalThis.fetch = /** @type {any} */ (respond(401, { code: 'TOTP_REQUIRED', message: 'second step' }));
    await assert.rejects(api.get('/session'), { code: 'TOTP_REQUIRED' });
    assert.deepEqual(seen, ['UNAUTHENTICATED', 'TOTP_REQUIRED']);
    await assert.rejects(api.get('/session', { quiet401: true }), { code: 'TOTP_REQUIRED' });
    assert.equal(seen.length, 2, 'quiet401 still suppresses the handler');
  } finally {
    globalThis.fetch = realFetch;
  }
});
