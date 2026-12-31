import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { UploadBatches } from '../src/lib/client/upload-batches.js';
import { fakeUpstream } from './fake-upstream.js';
import { CSRF, signIn, testConsole } from './helpers.js';

const KIB = 1024;
const MIB = 1024 * KIB;

/** @type {Awaited<ReturnType<typeof testConsole>>} */
let t;
/** @type {Awaited<ReturnType<typeof fakeUpstream>>} */
let upstream;
before(async () => {
  upstream = await fakeUpstream(({ res, url }) => {
    res.writeHead(200, { 'content-type': url.includes('preview') ? 'application/pdf' : 'application/json' });
    res.end(JSON.stringify({ version: { version: 2 }, job: { id: 'rnd_1' }, message: { id: 'msg_1' } }));
  });
  t = await testConsole({ urls: Object.fromEntries(['search', 'geo', 'shortlink', 'render', 'content', 'webhook-out', 'queue', 'payments'].map((s) => [s, upstream.url])) });
});
after(async () => { await t.app.close(); upstream.close(); });

const text = (/** @type {number} */ bytes) => 'x'.repeat(bytes);
const layout = (/** @type {number} */ bytes) => ({ blocks: [{ type: 'text', text: text(bytes) }] });
const links = (/** @type {number} */ bytes) => Array.from({ length: Math.ceil(bytes / 8000) }, (_, i) => ({ url: `https://example.com/${i}/${text(8000)}` }));

/** Route, method, a body of the given size, and the limit: the target service's own default. */
const ROUTES = /** @type {[string, string, (n: number) => object, number][]} */ ([
  ['PUT', 'atc-search/atc-search/indexes/blog/documents', (n) => ({ documents: [{ id: 'a', title: 't', body: text(n) }] }), 8 * MIB],
  ['PUT', 'atc-geo/atc-geo/collections/shops/places', (n) => ({ places: [{ id: 'a', name: 'n', lat: 1, lng: 1, attrs: { note: text(n) } }] }), 2 * MIB],
  ['POST', 'atc-shortlink/atc-shortlink/links/batch', (n) => ({ links: links(n) }), 2 * MIB],
  ['POST', 'atc-render/atc-render/templates/invoice/versions', (n) => ({ layout: layout(n) }), 4 * MIB],
  ['POST', 'atc-render/atc-render/templates', (n) => ({ name: 'invoice', layout: layout(n) }), 4 * MIB],
  ['POST', 'atc-render/atc-render/renders', (n) => ({ template: 'invoice', data: { note: text(n) } }), 4 * MIB],
  ['POST', 'atc-render/atc-render/preview', (n) => ({ layout: layout(n) }), 4 * MIB],
  ['PUT', 'atc-content/atc-content/namespaces/web/keys/k1', (n) => ({ values: Object.fromEntries(Array.from({ length: Math.ceil(n / 90_000) }, (_, i) => [`x${i}`, text(90_000)])) }), MIB],
  ['POST', 'atc-content/atc-content/namespaces/web/review', (n) => ({ decision: 'approve', items: [{ key: 'k1', locale: 'en', value: text(Math.min(n, 1_000_000)) }, { key: 'k2', locale: 'en', value: text(Math.max(1, n - 1_000_000)) }] }), MIB],
  ['POST', 'webhooks/atc-webhook-out/subscriptions', (n) => ({ name: 'hook', url: 'https://example.com/h', events: ['a.b'], filter: [{ path: 'a', op: 'eq', value: text(n) }] }), 128 * KIB],
  ['POST', 'atc-queue/atc-queue/queues/emails/messages', (n) => ({ body: text(n) }), 320 * KIB],
]);

test('routes that carry documents take what the target service accepts by default, and no more', async () => {
  const { cookie } = await signIn(t);
  for (const [method, path, body, limit] of ROUTES) {
    const size = Math.floor(limit * 0.8);
    upstream.seen.length = 0;
    const ok = await t.app.inject({ method, url: `/api/services/${path}`, headers: { cookie, ...CSRF }, payload: body(size) });
    assert.ok(ok.statusCode < 300, `${method} ${path} with ${size} bytes: ${ok.statusCode} ${ok.body.slice(0, 200)}`);
    assert.ok((upstream.seen.at(-1)?.body.length ?? 0) >= size, `${path} forwarded the whole body`);
    const over = await t.app.inject({ method, url: `/api/services/${path}`, headers: { cookie, ...CSRF }, payload: { pad: text(limit) } });
    assert.equal(over.statusCode, 413, `${method} ${path} stops at ${limit}`);
  }
});

test('an upload is split by count and by serialized bytes, and a record too large for any request is named', () => {
  const docs = Array.from({ length: 7 }, (_, i) => ({ id: `d${i}`, title: 'ğ'.repeat(10) }));
  const one = UploadBatches.bytes(docs[0]);
  assert.equal(one, JSON.stringify(docs[0]).length + 10, 'bytes, not characters');
  const byCount = UploadBatches.split(docs, { key: 'documents', maxItems: 3, maxBytes: MIB });
  assert.deepEqual(byCount.batches?.map((b) => b.length), [3, 3, 1]);
  const exact = UploadBatches.bytes({ documents: docs.slice(0, 2) });
  const byBytes = UploadBatches.split(docs, { key: 'documents', maxItems: 500, maxBytes: exact });
  assert.deepEqual(byBytes.batches?.map((b) => b.length), [2, 2, 2, 1]);
  for (const batch of byBytes.batches ?? []) assert.ok(UploadBatches.bytes({ documents: batch }) <= exact);
  assert.deepEqual(UploadBatches.split(docs, { key: 'documents', maxItems: 500, maxBytes: exact - 1 }).batches?.map((b) => b.length), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(byBytes.batches?.flat(), docs);
  const big = { id: 'huge', title: 'x'.repeat(200) };
  assert.deepEqual(UploadBatches.split([docs[0], big], { key: 'documents', maxItems: 500, maxBytes: 100 }), { batches: null, oversized: big });
});
