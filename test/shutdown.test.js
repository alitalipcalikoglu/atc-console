import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { Config } from '../src/config.js';
import { ServiceClients } from '../src/services/clients.js';
import { AuditClient } from '../src/services/audit-client.js';
import { PaymentsClient } from '../src/services/payments-client.js';
import { testConfig, testConsole } from './helpers.js';

const ecosystem = createRequire(import.meta.url)('../ecosystem.config.cjs').apps[0];
const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

test('shutdown: the force-exit budget follows the longest in-flight service call plus the audit drain; PM2 and Docker budgets exceed it', () => {
  const c = testConfig();
  const longest = ServiceClients.longestInFlightMs(c.serviceTimeoutMs);
  assert.equal(longest, Math.max(PaymentsClient.RECONCILE_MS, AuditClient.EXPORT_TIMEOUT_MS), 'reconciliation and export are the 600 s ceilings');
  assert.equal(ServiceClients.longestInFlightMs(120_000), 600_000, 'a large SERVICE_TIMEOUT_MS never shrinks the budget');
  assert.equal(ServiceClients.longestInFlightMs(900_000), 900_000, 'but a larger one raises it');
  const budget = c.forceExitMs(longest);
  assert.equal(budget, 600_000 + c.auditDrainMs + Config.SHUTDOWN_MARGIN_MS);
  assert.equal(budget, 610_000, 'the default budget the ecosystem comment and README state');
  assert.equal(c.auditDrainMs, 5_000);
  assert.equal(testConfig({ AUDIT_DRAIN_MS: '30s' }).auditDrainMs, 30_000);
  assert.throws(() => testConfig({ AUDIT_DRAIN_MS: '2m' }), /AUDIT_DRAIN_MS must be <= 60000 ms/);
  assert.ok(ecosystem.kill_timeout > budget, `kill_timeout ${ecosystem.kill_timeout} must exceed forceExitMs ${budget}`);
  assert.equal(ecosystem.wait_ready, true);
  assert.match(dockerfile, /^STOPSIGNAL SIGTERM$/m);
  assert.match(dockerfile, new RegExp(`stop -t ${Math.ceil(ecosystem.kill_timeout / 1000)}`), 'the Dockerfile names the same stop budget as PM2');
  assert.match(readme, new RegExp(`\`kill_timeout\` \\(${Math.round(ecosystem.kill_timeout / 1000)} s\\)`), 'the README states the PM2 budget');
  assert.match(readme, /610 s by default/);
});

test('shutdown: SIGTERM ends the process with exit code 0; readiness covers services.json', async () => {
  const t = await testConsole();
  try {
    const ready = await t.app.inject('/ready');
    assert.equal(ready.statusCode, 200, ready.body);
  } finally {
    assert.equal(await t.app.close(), 0, 'a clean shutdown exits 0');
  }
  const broken = await testConsole({ env: { SERVICES_FILE: '/nonexistent/services.json' } });
  try {
    assert.equal((await broken.app.inject('/health')).statusCode, 200, 'liveness does not depend on the services file');
    const ready = await broken.app.inject('/ready');
    assert.equal(ready.statusCode, 503, ready.body);
    assert.equal(ready.json().status, 'unavailable');
  } finally {
    await broken.app.close();
  }
});
