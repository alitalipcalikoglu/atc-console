import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Database } from '../src/db.js';
import { ConsoleRuntime } from '../src/lib/server/runtime.js';
import { ServiceSettingsStore } from '../src/store/service-settings-store.js';
import { CSRF, servicesDoc, servicesEnv, signIn, testConfig, testConsole } from './helpers.js';

const patch = { method: 'PATCH', url: '/api/services/atc-notify/settings' };

test('migration v7 -> v8: service settings get their table, existing data stays', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-db-v7v8-'));
  const path = join(dir, 'console.db');
  try {
    class V7Only extends Database {
      static MIGRATIONS = Database.MIGRATIONS.slice(0, 7);
    }
    const v7 = new V7Only(path);
    v7.prepare(`INSERT INTO audit (action, at) VALUES ('login.succeeded', 1)`).run();
    v7.close();
    const db = new Database(path);
    assert.equal(db.schemaVersion, 8);
    const store = new ServiceSettingsStore(db);
    assert.deepEqual(store.polling(), []);
    store.savePolling('a', { enabled: true, intervalSec: 15 }, 1);
    store.savePolling('a', { enabled: false, intervalSec: 60 }, 2);
    assert.deepEqual(store.polling(), [{ id: 'a', polling: { enabled: false, intervalSec: 60 } }]);
    assert.equal(/** @type {any} */ (db.prepare('SELECT COUNT(*) n FROM audit').get()).n, 1);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auto-refresh set in the console survives a restart while services.json stays as it was', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-settings-'));
  const env = { DB_PATH: join(dir, 'console.db'), SERVICES_FILE: join(dir, 'services.json') };
  const doc = /** @type {any} */ (servicesDoc());
  doc.services[0].polling = { enabled: true, intervalSec: 15 };
  writeFileSync(env.SERVICES_FILE, JSON.stringify(doc));
  const before = readFileSync(env.SERVICES_FILE, 'utf8');
  const saved = { ...process.env };
  Object.assign(process.env, servicesEnv);
  const open = () => new ConsoleRuntime(testConfig(env));
  try {
    const first = open();
    assert.deepEqual(first.registry.get('atc-notify')?.polling, { enabled: true, intervalSec: 15 }, 'the file gives the initial value');
    first.serviceSettings.savePolling('atc-notify', { enabled: false, intervalSec: 300 });
    first.serviceSettings.savePolling('gone-from-the-file', { enabled: true, intervalSec: 30 });
    first.db.close();
    const second = open();
    assert.deepEqual(second.registry.get('atc-notify')?.polling, { enabled: false, intervalSec: 300 });
    second.db.close();
    assert.equal(readFileSync(env.SERVICES_FILE, 'utf8'), before);
  } finally {
    for (const key of Object.keys(servicesEnv)) if (!(key in saved)) delete process.env[key];
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a setting that cannot be stored changes nothing and is not logged', async () => {
  const t = await testConsole();
  try {
    const { cookie } = await signIn(t);
    t.db.prepare(`CREATE TRIGGER refuse BEFORE INSERT ON service_settings BEGIN SELECT RAISE(ABORT, 'disk full'); END`).run();
    const res = await t.app.inject({ ...patch, headers: { cookie, ...CSRF }, payload: { polling: { enabled: true, intervalSec: 60 } } });
    assert.equal(res.statusCode, 500);
    const list = await t.app.inject({ url: '/api/services', headers: { cookie } });
    assert.deepEqual(list.json().items[0].polling, { enabled: false, intervalSec: 30 });
    assert.equal(t.audit.lastOf('service.settings.update'), null);
  } finally {
    await t.app.close();
  }
});
