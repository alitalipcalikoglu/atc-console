// @ts-nocheck -- this test supplies Svelte's compile-time `$state` rune at runtime.
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('toast queue represents success and API errors as text without interpreting markup', async () => {
  /** @type {any} */ (globalThis).$state = (/** @type {any} */ value) => value;
  const nativeTimeout = globalThis.setTimeout;
  globalThis.setTimeout = /** @type {typeof globalThis.setTimeout} */ (() => /** @type {any} */ (0));
  try {
    const { Toasts } = await import('../src/lib/client/toast.svelte.js?m7-test');
    const queue = new Toasts();
    queue.ok('saved');
    queue.error({ message: '<b>downstream failed</b>', service: 'fixture' });
    assert.deepEqual(queue.items.map(({ kind, text }) => ({ kind, text })), [
      { kind: 'ok', text: 'saved' },
      { kind: 'danger', text: '<b>downstream failed</b> (fixture)' },
    ]);
  } finally {
    globalThis.setTimeout = nativeTimeout;
    delete /** @type {any} */ (globalThis).$state;
  }
});

test('failures an admin has to act on are worded in the interface language, everything else as the service said it', async () => {
  globalThis.$state = (value) => value;
  try {
    const lib = '../src/lib/client'; // a computed path keeps the rune modules out of the plain type check
    const { ErrorText } = await import(`${lib}/error-text.js`);
    const { I18n, i18n } = await import(`${lib}/i18n.svelte.js`);
    const lang = i18n.lang;
    for (const l of ['tr', 'en']) {
      i18n.lang = l;
      for (const code of ['ACTOR_REQUIRED', 'ACTOR_SIGNATURE_INVALID', 'ACCOUNT_CHANGED', 'CHANGE_STALE']) {
        assert.ok(I18n.DICT[l][`err.${code}`], `${code} in ${l}`);
        assert.equal(ErrorText.of({ code, message: 'raw' }), I18n.DICT[l][`err.${code}`]);
      }
      assert.match(ErrorText.of({ code: 'ACTOR_REQUIRED' }), /actorSigningKeyEnv/, 'says what to set up');
      assert.equal(ErrorText.of({ code: 'OTHER', message: 'raw' }), 'raw');
      assert.equal(ErrorText.of(null, 'fallback'), 'fallback');
    }
    i18n.lang = lang;
  } finally {
    delete globalThis.$state;
  }
});
