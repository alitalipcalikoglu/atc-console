import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ServiceClient, ServiceError } from '../src/services/client.js';

/** A client whose service sends the headers and `start`, then goes on as `then` says. @param {string} start @param {(c: ReadableStreamDefaultController, signal: AbortSignal) => void} then @param {number} [status] */
const client = (start, then, status = 200) => new ServiceClient(/** @type {any} */ ({ id: 'atc-notify', type: 'atc-notify', url: 'http://notify.invalid' }), {
  timeoutMs: 50,
  fetch: /** @type {any} */ (async (/** @type {string} */ _url, /** @type {any} */ init) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(start)); then(c, init.signal); } }), { status })),
});
const stalls = (/** @type {ReadableStreamDefaultController} */ c, /** @type {AbortSignal} */ signal) => signal.addEventListener('abort', () => c.error(signal.reason));
const breaks = (/** @type {ReadableStreamDefaultController} */ c) => c.error(new TypeError('terminated'));

/** The abort timers alone do not keep the process running. @param {import('node:test').TestContext} t */
const keepAlive = (t) => { const timer = setInterval(() => {}, 1_000); t.after(() => clearInterval(timer)); };

test('ServiceClient: an answer that stalls or breaks off in its body is the same error as no answer', async (t) => {
  keepAlive(t);
  const is = (/** @type {string} */ code, /** @type {string} */ message) => (/** @type {unknown} */ e) => e instanceof ServiceError && e.code === code && e.message === message;
  await assert.rejects(client('{"items":', stalls).json('GET', '/v1/x'), is('UPSTREAM_UNREACHABLE', 'atc-notify timed out'));
  await assert.rejects(client('{"items":', stalls).json('GET', '/v1/x', { distinguishTimeout: true }), is('UPSTREAM_TIMEOUT', 'atc-notify timed out'));
  await assert.rejects(client('{"items":', breaks).json('GET', '/v1/x'), is('UPSTREAM_UNREACHABLE', 'atc-notify unreachable: terminated'));
  await assert.rejects(client('up 1\n', breaks).metricsSamples(), is('UPSTREAM_UNREACHABLE', 'atc-notify unreachable: terminated'));
  await assert.rejects(client('{"error":', breaks, 409).json('GET', '/v1/x'), (e) => e instanceof ServiceError && e.statusCode === 409 && e.message === 'atc-notify responded 409', 'the status is known, only the reason is missing');
});

test('ServiceClient: info() stays tolerant when the body breaks off, as when the service is unreachable', async () => {
  assert.deepEqual(await client('{"version":', breaks).info(), { ok: false, error: 'atc-notify unreachable: terminated' });
});

test('ServiceClient: an answer over the limit is refused while it arrives', async () => {
  let sent = 0;
  const endless = client('', (c) => { c.close(); });
  endless.fetch = /** @type {any} */ (async () => new Response(new ReadableStream({ pull(c) { sent += 1; if (sent > 200) c.close(); else c.enqueue(new Uint8Array(1_048_576).fill(97)); } })));
  await assert.rejects(endless.json('GET', '/v1/x'), (e) => e instanceof ServiceError && e.code === 'UPSTREAM_TOO_LARGE' && e.statusCode === 502);
  assert.ok(sent < 70, `${sent} MiB read`);
});
