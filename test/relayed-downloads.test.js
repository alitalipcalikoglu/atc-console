import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { fakeUpstream } from './fake-upstream.js';
import { signIn, testConsole } from './helpers.js';

const TIMEOUT_MS = 800;
const RJ = 'rnd_mv8abcde0123456789abcdef';
const PDF = `/api/services/atc-render/atc-render/renders/${RJ}/pdf`;

/** How the fake render service sends the PDF: `trickle` steadily, `stall` after one chunk, `endless`. */
let mode = 'trickle';
/** @type {Promise<unknown>} */
let upstreamClosed;
/** @type {Awaited<ReturnType<typeof testConsole>>} */
let t;
/** @type {Awaited<ReturnType<typeof fakeUpstream>>} */
let upstream;
/** @type {string} */
let cookie;

before(async () => {
  upstream = await fakeUpstream(({ res }) => {
    upstreamClosed = once(res, 'close');
    res.writeHead(200, { 'content-type': 'application/pdf' });
    res.flushHeaders();
    res.write(Buffer.alloc(1000));
    if (mode === 'stall') return;
    let sent = 1;
    const timer = setInterval(() => {
      res.write(Buffer.alloc(1000));
      // Twice the timeout in total, every pause well under it.
      if (mode === 'trickle' && ++sent === 16) { clearInterval(timer); res.end(); }
    }, TIMEOUT_MS / 8);
    res.on('close', () => clearInterval(timer));
  });
  t = await testConsole({ urls: { render: upstream.url }, env: { SERVICE_TIMEOUT_MS: String(TIMEOUT_MS) } });
  ({ cookie } = await signIn(t));
});
after(async () => { await t.app.close(); upstream.close(); });

test('a download that keeps arriving is not cut at the service timeout', async () => {
  mode = 'trickle';
  const started = Date.now();
  const res = await fetch(`${t.origin}${PDF}`, { headers: { cookie } });
  assert.equal(res.status, 200);
  assert.equal((await res.arrayBuffer()).byteLength, 16_000);
  assert.ok(Date.now() - started > TIMEOUT_MS, 'the transfer outlasted the timeout');
});

test('a download whose service goes silent is cut, at both ends', async () => {
  mode = 'stall';
  const res = await fetch(`${t.origin}${PDF}`, { headers: { cookie }, signal: AbortSignal.timeout(TIMEOUT_MS * 5) });
  assert.equal(res.status, 200);
  await assert.rejects(res.arrayBuffer(), (/** @type {Error} */ err) => err.name !== 'TimeoutError', 'the console broke the transfer off itself');
  await upstreamClosed;
});

test('a browser that goes away releases the service connection', async () => {
  mode = 'endless';
  const abort = new AbortController();
  const res = await fetch(`${t.origin}${PDF}`, { headers: { cookie }, signal: abort.signal });
  await res.body?.getReader().read();
  abort.abort();
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('the upstream connection stayed open')), TIMEOUT_MS * 3).unref());
  await Promise.race([upstreamClosed, late]);
});
