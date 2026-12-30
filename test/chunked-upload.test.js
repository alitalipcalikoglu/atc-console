import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChunkedUpload } from '../src/lib/client/chunked-upload.js';

test('only a 409 that names chunks asks for a resend, and only of chunks the upload has', () => {
  const error = (/** @type {number} */ status, /** @type {unknown} */ missing) => ({ status, details: { missing } });
  assert.deepEqual(ChunkedUpload.missing(error(409, [0, 2]), 3), [0, 2]);
  assert.deepEqual(ChunkedUpload.missing(error(409, [2, 3, -1, 1.5, '0']), 3), [2]);
  assert.deepEqual(ChunkedUpload.missing(error(409, undefined), 3), []);
  assert.deepEqual(ChunkedUpload.missing(error(500, [0]), 3), []);
  assert.deepEqual(ChunkedUpload.missing(new Error('offline'), 3), []);
});

test('a 507 means the storage takes nothing more', () => {
  assert.equal(ChunkedUpload.isFull({ status: 507 }), true);
  assert.equal(ChunkedUpload.isFull({ status: 500 }), false);
});
