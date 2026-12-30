import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LimitRows } from '../src/lib/client/limits.js';

test('an override that blocks is told apart from one that only changes limits', () => {
  assert.equal(LimitRows.blocks({ capacity: 0 }), true);
  assert.equal(LimitRows.blocks({ limits: [{ window: 3600, limit: 0 }] }), true);
  assert.equal(LimitRows.blocks({ limits: [{ window: 60, limit: 5 }, { window: 3600, limit: 0 }] }), true);
  assert.equal(LimitRows.blocks({ capacity: 10 }), false);
  assert.equal(LimitRows.blocks({ limits: [{ window: 60, limit: 5 }] }), false);
  assert.equal(LimitRows.blocks({}), false);
});
