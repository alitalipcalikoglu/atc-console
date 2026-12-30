import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ConsoleLogger } from '@atc-web/atc-service-core/log';
import { RequestErrorLog } from '../src/lib/server/request-error-log.js';

const event = { route: { id: '/(app)/services/[sid]/users/[id]' }, request: { method: 'GET' }, locals: { requestId: 'r1' } };

/** What a record writes, on any console method. @param {import('node:test').TestContext} t @param {any} input */
function written(t, input) {
  /** @type {string[]} */ const lines = [];
  for (const m of /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug'])) t.mock.method(console, m, (/** @type {unknown[]} */ ...args) => { lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')); });
  RequestErrorLog.record(new ConsoleLogger({ level: 'info' }), { event, ...input });
  t.mock.restoreAll();
  return lines.join('\n');
}

test('request errors: an unexpected one is logged with its route pattern and without data, a refused argument without its value, an expected one not at all', (t) => {
  const failure = Object.assign(new Error('GET https://auth.example/v1/users?q=SECRET failed for SECRET@example.com'), { params: { id: 'SECRET' } });
  const line = written(t, { kind: 'unknown', error: failure });
  assert.doesNotMatch(line, /SECRET/);
  assert.match(line, /https:\/\/auth\.example\//);
  assert.match(line, /\/\(app\)\/services\/\[sid\]\/users\/\[id\]/);
  assert.match(line, /r1/);
  const refused = written(t, { kind: 'validation', error: { status: 400, message: 'Bad Request' }, issues: [{ message: 'SECRET is no address' }] });
  assert.doesNotMatch(refused, /SECRET/);
  assert.match(refused, /request arguments refused/);
  for (const kind of ['app', 'framework']) assert.equal(written(t, { kind, error: { status: 404, message: 'Not Found: /SECRET' } }), '');
});

test('request errors: the hook replaces the raw report of SvelteKit, and a failed start is cleaned too', () => {
  const hook = readFileSync(new URL('../src/hooks.server.ts', import.meta.url), 'utf8');
  assert.match(hook, /export const handleError: HandleServerError = \(input\) => \{\s*RequestErrorLog\.record\(/);
  const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(server, /console\.error\(err\)/);
});
