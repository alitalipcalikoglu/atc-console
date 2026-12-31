import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Database } from '../src/db.js';
import { AuditStore } from '../src/store/audit-store.js';

const SECRET = 'S'.repeat(40);
const headers = { authorization: `Bearer ${SECRET}`, 'x-tenant': 'shop-1' };

test('audit log: secrets are masked before an entry is stored or forwarded', () => {
  const store = new AuditStore(new Database(':memory:'));
  /** @type {any[]} */ const forwarded = [];
  store.onRecord = (entry) => forwarded.push(entry.meta);
  store.record({ action: 'atc-queue.queue.upsert', meta: { service: 'q', settings: { paused: false, push: { url: 'https://e.example/h', secret: SECRET, retry: null } } } });
  store.record({ action: 'atc-scheduler.job.update', meta: { patch: { enabled: true, target: { url: 'https://e.example/r', method: 'POST', headers, body: { key: SECRET } } } } });
  store.record({ action: 'x.y', meta: { patch: { auth: { type: 'bearer', token: SECRET }, headers, password: SECRET, clientSecret: SECRET, apiKey: SECRET } } });
  store.record({ action: 'x.z', meta: { patch: { password: null, mustChangePassword: true, tokenUrl: 'https://e.example/t' }, passwordSet: true, body: { capacity: 5 } } });
  const stored = store.list({ limit: 10 }).map((r) => JSON.parse(/** @type {string} */ (r.meta))).reverse();
  assert.ok(!JSON.stringify([stored, forwarded]).includes(SECRET));
  assert.deepEqual(stored, forwarded);
  assert.deepEqual(stored[0].settings, { paused: false, push: { url: 'https://e.example/h', secret: '[set]', retry: null } });
  assert.deepEqual(stored[1].patch, { enabled: true, target: { url: 'https://e.example/r', method: 'POST', headers: ['authorization', 'x-tenant'] } });
  assert.deepEqual(stored[2].patch, { auth: { type: 'bearer' }, headers: ['authorization', 'x-tenant'], password: '[set]', clientSecret: '[set]', apiKey: '[set]' });
  assert.deepEqual(stored[3], { patch: { password: null, mustChangePassword: true, tokenUrl: 'https://e.example/t' }, passwordSet: true, body: { capacity: 5 } });
});

test('migration v6 -> v7: secrets already in the audit log are redacted, the rows stay', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-db-v6v7-'));
  const path = join(dir, 'console.db');
  try {
    class V6Only extends Database {
      static MIGRATIONS = Database.MIGRATIONS.slice(0, 6);
    }
    const v6 = new V6Only(path);
    const insert = v6.prepare(`INSERT INTO audit (admin_id, admin_username, action, target, meta, ip, at) VALUES ('adm_1', 'ayse', ?, 't', ?, '10.0.0.1', 5)`);
    insert.run('atc-queue.queue.upsert', JSON.stringify({ service: 'q', created: true, settings: { paused: false, push: { url: 'https://e.example/h', secret: SECRET } } }));
    insert.run('atc-queue.queue.upsert', JSON.stringify({ service: 'q', settings: { push: null } }));
    insert.run('atc-scheduler.job.update', JSON.stringify({ service: 's', patch: { enabled: false, target: { url: 'https://e.example/r', headers, body: [SECRET] } } }));
    insert.run('atc-scheduler.job.update', JSON.stringify({ service: 's', patch: { target: { url: 'https://e.example/r', headers: {}, body: null } } }));
    insert.run('atc-scheduler.job.update', JSON.stringify({ service: 's', patch: { enabled: true } }));
    v6.close();

    const v7 = new Database(path);
    assert.equal(v7.schemaVersion, Database.MIGRATIONS.length);
    const rows = /** @type {any[]} */ (v7.prepare('SELECT admin_username, action, target, meta, ip, at FROM audit ORDER BY id').all());
    assert.ok(!JSON.stringify(rows).includes(SECRET));
    assert.deepEqual(rows.map((r) => [r.admin_username, r.target, r.ip, r.at]), Array(5).fill(['ayse', 't', '10.0.0.1', 5]));
    assert.deepEqual(rows.map((r) => JSON.parse(r.meta)), [
      { service: 'q', created: true, settings: { paused: false, push: { url: 'https://e.example/h', secret: '[set]' } } },
      { service: 'q', settings: { push: null } },
      { service: 's', patch: { enabled: false, target: { url: 'https://e.example/r', headers: ['authorization', 'x-tenant'] } } },
      { service: 's', patch: { target: { url: 'https://e.example/r', headers: [] } } },
      { service: 's', patch: { enabled: true } },
    ]);
    v7.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
