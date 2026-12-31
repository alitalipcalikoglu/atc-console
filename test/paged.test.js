// @ts-nocheck -- this test supplies Svelte's compile-time `$state` rune at runtime.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

let Paged;
before(async () => {
  globalThis.$state = (value) => value;
  ({ Paged } = await import(`../src/lib/client/${'paged.svelte.js'}`)); // a computed path keeps the rune module out of the plain type check
});
after(() => { delete globalThis.$state; });

/** A fetch whose answers are released by hand. */
class Upstream {
  asked = [];
  fetch = (query, cursor) => new Promise((resolve, reject) => { this.asked.push({ query, cursor, resolve: (items, nextCursor = null) => resolve({ items, nextCursor }), reject }); });
}

const setup = () => {
  const upstream = new Upstream();
  const filter = { value: 'a' };
  return { upstream, filter, list: new Paged(() => filter.value, upstream.fetch) };
};

test('the next page continues the filter of the rows on screen, not the one being typed', async () => {
  const { upstream, filter, list } = setup();
  const first = list.load();
  upstream.asked[0].resolve([1], 'c1');
  await first;
  filter.value = 'ab';
  const next = list.loadMore();
  upstream.asked[1].resolve([2]);
  await next;
  assert.deepEqual([upstream.asked[1].query, upstream.asked[1].cursor], ['a', 'c1']);
  assert.deepEqual([list.items, list.cursor, list.more], [[1, 2], null, false]);
});

test('a slow older first page does not replace a newer one', async () => {
  const { upstream, filter, list } = setup();
  const older = list.load();
  filter.value = 'b';
  const newer = list.load();
  upstream.asked[1].resolve(['new']);
  await newer;
  upstream.asked[0].resolve(['old'], 'c-old');
  await older;
  assert.deepEqual([list.items, list.cursor, list.loading], [['new'], null, false]);
});

test('a late next page or its failure is dropped once the list was loaded again', async () => {
  const { upstream, list } = setup();
  const first = list.load();
  upstream.asked[0].resolve([1], 'c1');
  await first;
  const late = list.loadMore();
  const again = list.load();
  assert.equal(await list.loadMore(), undefined);
  assert.equal(upstream.asked.length, 3, 'no next page of a list that is being replaced');
  upstream.asked[2].resolve([9], 'c9');
  await again;
  upstream.asked[1].resolve([2]);
  await late;
  assert.deepEqual([list.items, list.cursor, list.more], [[9], 'c9', false]);
  const failing = list.loadMore();
  list.seed(['seeded'], 'c2');
  upstream.asked[3].reject(new Error('late failure'));
  await failing;
  assert.deepEqual([list.items, list.cursor, list.error], [['seeded'], 'c2', null]);
});

test('one next page at a time, and its failure reaches the caller', async () => {
  const { upstream, list } = setup();
  list.seed([1], 'c1');
  const next = list.loadMore();
  await list.loadMore();
  assert.equal(upstream.asked.length, 1);
  upstream.asked[0].reject(new Error('down'));
  await assert.rejects(next, /down/);
  assert.deepEqual([list.items, list.cursor, list.more], [[1], 'c1', false]);
});

test('a failed load is kept as the error', async () => {
  const { upstream, list } = setup();
  const load = list.load();
  upstream.asked[0].reject(new Error('down'));
  await load;
  assert.match(list.error.message, /down/);
  assert.equal(list.loading, false);
});

test('loading the same filter again keeps every page on screen', async () => {
  const { upstream, list } = setup();
  const first = list.load();
  upstream.asked[0].resolve([1], 'c1');
  await first;
  const next = list.loadMore();
  upstream.asked[1].resolve([2], 'c2');
  await next;
  const again = list.load();
  upstream.asked[2].resolve([10], 'd1');
  await new Promise(setImmediate);
  assert.deepEqual([list.items, upstream.asked[3]?.cursor], [[1, 2], 'd1'], 'the rows stay until every page is read');
  upstream.asked[3].resolve([20], 'd2');
  await again;
  assert.deepEqual([list.items, list.cursor], [[10, 20], 'd2']);
});

test('a first page that came with a detail does not take loaded pages away', async () => {
  const { upstream, list } = setup();
  list.seed([1], 'c1');
  const next = list.loadMore();
  upstream.asked[0].resolve([2], 'c2');
  await next;
  list.seed([10], 'd1');
  assert.deepEqual(list.items, [1, 2]);
  upstream.asked[1].resolve([10], 'd1');
  await new Promise(setImmediate);
  upstream.asked[2].resolve([20]);
  await new Promise(setImmediate);
  assert.deepEqual([list.items, list.cursor], [[10, 20], null]);
});

test('another filter starts at its first page', async () => {
  const { upstream, filter, list } = setup();
  list.seed([1], 'c1');
  const next = list.loadMore();
  upstream.asked[0].resolve([2], 'c2');
  await next;
  filter.value = 'b';
  const other = list.load();
  upstream.asked[1].resolve([5], 'e1');
  await other;
  assert.deepEqual([upstream.asked.length, list.items, list.cursor], [2, [5], 'e1']);
});
