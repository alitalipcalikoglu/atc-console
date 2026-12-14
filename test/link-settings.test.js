import test from 'node:test';
import assert from 'node:assert/strict';
import { LinkSettings } from '../src/lib/client/link-settings.js';
import { SearchTools } from '../src/lib/client/search-tools.js';
import { TimeZones } from '../src/lib/client/time-zones.js';

test('LinkSettings: a create names only what departs from the defaults', () => {
  const v = LinkSettings.from();
  assert.deepEqual(LinkSettings.toBody(v), { body: { permanent: false, tags: [], note: null, expiresAt: null, maxClicks: null } });
  v.utm = 'fixed'; v.utmParams = { utm_source: ' news ' }; v.domain = 'go.example.com'; v.interstitial = true; v.password = 'secret'; v.webhookUrl = 'https://hooks.example.com/c'; v.dedupe = true; v.tags = 'a, b';
  const { body } = /** @type {{ body: Record<string, unknown> }} */ (LinkSettings.toBody(v));
  assert.deepEqual([body.utm, body.utmParams, body.domain, body.interstitial, body.password, body.webhookUrl, body.dedupe, body.tags], ['fixed', { utm_source: 'news' }, 'go.example.com', true, 'secret', 'https://hooks.example.com/c', true, ['a', 'b']]);
});

test('LinkSettings: an edit sends only what changed and removes a password on request', () => {
  const initial = { url: 'https://e.com', code: 'abc', utm: 'strip', utmParams: null, targets: null, domain: 'go.example.com', interstitial: false, webhookUrl: null, passwordProtected: true, tags: [], note: null, permanent: false };
  const v = LinkSettings.from(initial);
  assert.equal(v.passwordMode, 'keep');
  const same = /** @type {{ body: Record<string, unknown> }} */ (LinkSettings.toBody(v, initial)).body;
  for (const k of ['utm', 'targets', 'domain', 'interstitial', 'webhookUrl', 'password']) assert.equal(k in same, false, k);
  v.domain = ''; v.passwordMode = 'remove';
  const changed = /** @type {{ body: Record<string, unknown> }} */ (LinkSettings.toBody(v, initial)).body;
  assert.deepEqual([changed.domain, changed.password], [null, null]);
});

test('LinkSettings: problems and a bad expiry are reported', () => {
  const v = LinkSettings.from();
  v.utm = 'fixed';
  v.password = 'abc';
  v.webhookUrl = 'http://x.example.com';
  assert.deepEqual([LinkSettings.problems(v).utm, LinkSettings.problems(v).password, LinkSettings.problems(v).webhook], [true, true, true]);
  v.expires = 'nope';
  assert.deepEqual(LinkSettings.toBody(v), { error: 'date' });
});

test('SearchTools.browseQuery: q, repeated filter values, facets and the cursor; never sort or highlight', () => {
  const qs = SearchTools.browseQuery({ q: ' red shoes ', filters: { color: ['red', 'blue,green'], price: ['between:1,5'] }, facets: ['brand', 'color'], limit: 20, cursor: 'abc' });
  const p = new URLSearchParams(qs);
  assert.deepEqual([p.get('q'), p.get('facets'), p.getAll('filter.color'), p.getAll('filter.price'), p.get('cursor'), p.get('limit')], ['red shoes', 'brand,color', ['red', 'blue,green'], ['between:1,5'], 'abc', '20']);
  assert.equal(p.has('sort') || p.has('highlight'), false);
  assert.equal(SearchTools.browseQuery({ q: '', filters: {}, facets: [], limit: 5 }), 'limit=5');
});

test('TimeZones: the list holds UTC, the local zone and any extra zone, sorted', () => {
  const zones = TimeZones.list(['Etc/Custom']);
  assert.ok(zones.includes('UTC') && zones.includes('Europe/Istanbul') && zones.includes('Etc/Custom'));
  assert.deepEqual(zones, [...zones].sort((a, b) => a.localeCompare(b)));
  assert.ok(TimeZones.local().length > 0);
});
