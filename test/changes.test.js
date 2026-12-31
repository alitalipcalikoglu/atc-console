import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Changes } from '../src/lib/client/changes.js';

test('only the fields that differ from what the form opened with are sent', () => {
  const opened = { name: 'a', retry: { max: 3, backoffSec: 5 }, tags: ['x'], note: null };
  assert.deepEqual(Changes.of({ name: 'a', retry: { backoffSec: 5, max: 3 }, tags: ['x'], note: null }, opened), {});
  assert.deepEqual(Changes.of({ name: 'b', retry: { max: 4, backoffSec: 5 }, tags: ['x'], note: '' }, opened), { name: 'b', retry: { max: 4, backoffSec: 5 }, note: '' });
});
