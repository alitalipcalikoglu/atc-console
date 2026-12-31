import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Api } from '../src/lib/client/api.js';
import { fakeUpstream } from './fake-upstream.js';
import { CSRF, signIn, testConsole } from './helpers.js';

/** @type {Awaited<ReturnType<typeof testConsole>>} */
let t;
/** @type {Awaited<ReturnType<typeof fakeUpstream>>} */
let upstream;
before(async () => {
  upstream = await fakeUpstream();
  t = await testConsole({ urls: { ratelimit: upstream.url, search: upstream.url, geo: upstream.url } });
});
after(async () => { await t.app.close(); upstream.close(); });

const IDS = ['user@example.com', 'blog/hello', 'café', '50%', 'a%2Fb', 'two words', '...', 'x'.repeat(200)];
const ROUTES = /** @type {[string, string, string, object?][]} */ ([
  ['GET', 'atc-ratelimit/atc-ratelimit/policies/api/subjects/:id', '/v1/policies/api/subjects/:id'],
  ['DELETE', 'atc-ratelimit/atc-ratelimit/policies/api/subjects/:id/usage', '/v1/policies/api/subjects/:id/usage'],
  ['PUT', 'atc-ratelimit/atc-ratelimit/policies/api/overrides/:id', '/v1/policies/api/overrides/:id', { capacity: 1 }],
  ['DELETE', 'atc-ratelimit/atc-ratelimit/policies/api/overrides/:id', '/v1/policies/api/overrides/:id'],
  ['GET', 'atc-search/atc-search/indexes/blog/documents/:id', '/v1/indexes/blog/documents/:id'],
  ['DELETE', 'atc-search/atc-search/indexes/blog/documents/:id', '/v1/indexes/blog/documents/:id'],
  ['DELETE', 'atc-geo/atc-geo/collections/shops/places/:id', '/v1/collections/shops/places/:id'],
]);

test('subjects, documents and places with any id reach the same record at the service', async () => {
  const { cookie } = await signIn(t);
  for (const [method, path, expected, payload] of ROUTES) {
    for (const id of IDS) {
      upstream.seen.length = 0;
      const res = await t.app.inject({ method, url: `/api/services/${path.replace(':id', encodeURIComponent(id))}`, headers: { cookie, ...CSRF }, payload });
      assert.ok(res.statusCode < 300, `${method} ${path} ${id}: ${res.statusCode} ${res.body}`);
      assert.equal(upstream.seen.at(-1)?.url, expected.replace(':id', encodeURIComponent(id)), `${method} ${path} ${id}`);
    }
  }
});

test('an id of . or .. is refused before it is sent, so it cannot reach the parent resource', async () => {
  const api = new Api();
  for (const id of ['.', '..', '%2e%2E']) {
    for (const path of [`/services/s/atc-search/indexes/blog/documents/${id}`, `/services/s/atc-ratelimit/policies/api/subjects/${id}/usage`]) {
      await assert.rejects(api.delete(path), { code: 'UNADDRESSABLE_ID' }, path);
    }
  }
  // Only whole segments of the path count.
  Api.assertAddressable('/services/s/atc-geo/collections/shops/places/...?next=..');
});
