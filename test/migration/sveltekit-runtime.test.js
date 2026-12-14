import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Config } from '../../src/config.js';
import { ConsoleRuntime, Runtime } from '../../src/lib/server/runtime.js';

// Readiness loads services.json; a minimal one keeps this test independent of the checkout's own file.
const scratch = mkdtempSync(join(tmpdir(), 'console-runtime-'));
const servicesFile = join(scratch, 'services.json');
writeFileSync(servicesFile, JSON.stringify({ services: [{ id: 'atc-gateway', type: 'atc-gateway', url: 'http://127.0.0.1:1' }] }));
const config = Config.fromEnv({
  DB_PATH: ':memory:',
  LOG_LEVEL: 'silent',
  COOKIE_SECURE: 'false',
  SCRYPT_LOG_N: '14',
  SERVICES_FILE: servicesFile,
});
const runtime = Runtime.initialize({ config, start: false });

after(async () => { await runtime.finishShutdown(); rmSync(scratch, { recursive: true, force: true }); });

test('M2 runtime owns one process-scoped database and one maintenance lifecycle', () => {
  const again = Runtime.initialize({ config, start: false });
  assert.equal(again, runtime);
  assert.equal(again.db, runtime.db);
  assert.deepEqual(Runtime.diagnostics(), {
    initializations: 1,
    state: 'initialized',
    maintenanceActive: false,
  });

  runtime.start();
  const timer = runtime.maintenance.timer;
  assert.ok(timer);
  runtime.start();
  assert.equal(runtime.maintenance.timer, timer);
  assert.equal(runtime.db.schemaVersion, 6);
  runtime.checkReadiness();
  assert.deepEqual(Runtime.diagnostics(), {
    initializations: 1,
    state: 'ready',
    maintenanceActive: true,
  });
});

test('M2 runtime shutdown stops maintenance and closes resources idempotently', async () => {
  runtime.beginShutdown();
  runtime.beginShutdown();
  assert.equal(runtime.maintenance.timer, null);
  // A request that passed the hook before SIGTERM must answer 503 with Retry-After, never an unhandled 500.
  assert.throws(() => Runtime.get(), (error) => {
    const e = /** @type {any} */ (error);
    return e.code === 'SHUTTING_DOWN' && e.statusCode === 503 && e.details?.retryAfterSec === Runtime.RETRY_AFTER_SEC;
  });
  await runtime.finishShutdown();
  await runtime.finishShutdown();
  assert.equal(runtime.state, 'stopped');
  assert.throws(() => runtime.db.ping());
});

test('M2 readiness fails when the shared database connection is unavailable', async () => {
  const broken = new ConsoleRuntime(config);
  broken.start();
  broken.db.close();
  broken.closed = true;
  assert.throws(() => broken.checkReadiness());
  await broken.finishShutdown();
});

test('M2 wrapper is adapter-node only and operational routes contain no proxy or application API', () => {
  const wrapper = readFileSync(new URL('../../server.mjs', import.meta.url), 'utf8');
  assert.match(wrapper, /build\/handler\.js/);
  assert.match(wrapper, /createHttpServer\(handler\)/);
  assert.match(wrapper, /createHttpsServer/);
  assert.doesNotMatch(wrapper, /from\s+['"](?:fastify|express)|\bproxy\s*\(|\broute\s*\(/i);

  const routeFiles = [
    '../../src/routes/health/+server.ts',
    '../../src/routes/ready/+server.ts',
    '../../src/routes/v1/info/+server.ts',
    '../../src/routes/openapi.yaml/+server.ts',
  ];
  for (const file of routeFiles) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /export const GET/);
    assert.doesNotMatch(source, /from\s+['"].*fastify|\bfetch\s*\(|event\.locals|\/api\//i);
  }
});
