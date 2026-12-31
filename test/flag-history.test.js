import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FlagHistory } from '../src/lib/client/flag-history.js';
import { Dictionary } from '../src/lib/client/i18n/dictionary.js';

test('flag history: every recorded action, the environment a new flag gets included, has a name in both languages', () => {
  for (const action of ['flag.create', 'flag.update', 'flag.delete', 'env.create', 'env.update', 'env.copy', 'change.requested', 'change.rejected', 'change.expired']) {
    const key = FlagHistory.key(action);
    assert.ok(key, action);
    for (const lang of /** @type {const} */ (['en', 'tr'])) assert.ok(Dictionary.join()[lang][key], `${lang} ${key}`);
  }
  assert.equal(FlagHistory.key('constructor'), null);
});
