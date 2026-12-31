// @ts-nocheck -- this test supplies Svelte's compile-time `$state` rune at runtime.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

let DialogError;
before(async () => {
  globalThis.$state = (value) => value;
  globalThis.$state.raw = (value) => value;
  ({ DialogError } = await import(`../src/lib/client/${'dialog-error.svelte.js'}`)); // a computed path keeps the rune module out of the plain type check
});
after(() => { delete globalThis.$state; });

const setup = () => {
  const toasted = [];
  return { toasted, failure: new DialogError({ error: (e) => toasted.push(e) }) };
};

test('a refused save is shown in the open dialog, not as a toast', () => {
  const { toasted, failure } = setup();
  const close = failure.watch();
  const refused = new Error('name already taken');
  failure.show(refused);
  assert.deepEqual([failure.error, toasted], [refused, []]);
  failure.clear();
  assert.equal(failure.error, null);
  close();
});

test('with no dialog on screen the failure is a toast', () => {
  const { toasted, failure } = setup();
  failure.show('down');
  assert.deepEqual([failure.error, toasted], [null, ['down']]);
});

test('a confirmation closing over a form leaves the failure in the form, the last dialog forgets it', () => {
  const { failure } = setup();
  const form = failure.watch();
  const confirm = failure.watch();
  failure.show('refused');
  confirm();
  confirm();
  assert.equal(failure.error, 'refused');
  form();
  assert.equal(failure.error, null);
});
