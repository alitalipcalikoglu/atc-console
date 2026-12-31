import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/lib/client/api.js';
import { JobErrors } from '../src/lib/client/job-errors.js';

test('job form: a refused target key is told apart from other errors and keeps the words of the service', () => {
  const message = 'target key "flags" may only be sent to https://flags.example (TARGET_KEYS)';
  assert.equal(JobErrors.targetKey(new ApiError(400, { code: 'TARGET_KEY_MISMATCH', message })), message);
  assert.equal(JobErrors.targetKey(new ApiError(400, { code: 'UNKNOWN_TARGET_KEY', message: 'x' })), 'x');
  assert.equal(JobErrors.targetKey(new ApiError(400, { code: 'VALIDATION', message: 'x' })), '');
  assert.equal(JobErrors.targetKey(undefined), '');
});
