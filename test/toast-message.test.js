// @ts-nocheck -- this test supplies Svelte's compile-time `$state` rune at runtime.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

let Toasts;
before(async () => {
  globalThis.$state = (value) => value;
  ({ Toasts } = await import(`../src/lib/client/${'toast.svelte.js'}`));
});
after(() => { delete globalThis.$state; });

test('a sentence given to an error toast is what the toast says', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const toasts = new Toasts();
  toasts.error('3 values are not publishable');
  toasts.error(Object.assign(new Error('boom'), { service: 'atc-content' }));
  toasts.error({});
  assert.deepEqual(toasts.items.map((x) => x.text), ['3 values are not publishable', 'boom (atc-content)', 'Something went wrong']);
});
