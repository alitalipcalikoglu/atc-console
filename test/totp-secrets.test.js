import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ConfigError } from '@atc-web/atc-service-core/config';
import { SecretBox } from '@atc-web/atc-service-core/secrets';
import { Totp } from '../src/crypto/totp.js';
import { TotpKeyring } from '../src/crypto/totp-keyring.js';
import { Database } from '../src/db.js';
import { ConsoleAuth } from '../src/domain/console-auth.js';
import { AdminStore } from '../src/store/admin-store.js';
import { AuditStore } from '../src/store/audit-store.js';
import { SessionStore } from '../src/store/session-store.js';
import { PasswordHasher } from '../src/crypto/password.js';
import { silentLog } from './helpers.js';

const key1 = randomBytes(32);

/** @param {import('../src/db.js').Database} db @param {TotpKeyring|null} keyring */
function fullAuth(db, keyring) {
  const admins = new AdminStore(db, keyring);
  const sessions = new SessionStore(db);
  const audit = new AuditStore(db);
  const hasher = new PasswordHasher({ logN: 14 });
  return new ConsoleAuth({
    admins, sessions, audit, hasher, keyring, log: silentLog,
    options: { sessionTtlMs: 3_600_000, sessionIdleMs: 3_600_000, loginMaxFailures: 5, lockoutMs: 60_000, totpIssuer: 'test' },
  });
}

test('seal/unseal round trip through the real enrolment and verification path', () => {
  const db = new Database(':memory:');
  const keyring = new TotpKeyring({ current: key1 });
  const admins = new AdminStore(db, keyring);
  const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);

  const auth = fullAuth(db, keyring);
  const { secret } = auth.startTotp(admin);
  const stored = /** @type {string} */ (admins.byId(admin.id)?.totp_secret);
  assert.notEqual(stored, secret, 'the raw column is sealed, not the plaintext secret');
  assert.equal(SecretBox.peekKeyId(stored), keyring.currentId, 'sealed under the current key');
  assert.equal(keyring.open(stored), secret, 'opening it recovers the exact enrolled secret');
});

test('reseal refuses to start (ConfigError naming the row) when a totp_secret is not a sealed value -- it is never sealed as if it were a plaintext secret', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-totp-unsealed-'));
  const path = join(dir, 'console.db');
  try {
    const db1 = new Database(path);
    const admin = new AdminStore(db1, null).create({ username: 'raw', name: 'Raw', passwordHash: 'h', role: 'admin' }, 1000);
    db1.prepare('UPDATE admins SET totp_secret = ? WHERE id = ?').run('NOTSEALED', admin.id);
    db1.close();

    const db2 = new Database(path);
    assert.throws(
      () => AdminStore.reseal(db2, new TotpKeyring({ current: key1 })),
      (/** @type {any} */ e) => e instanceof ConfigError && e.message.includes(admin.id),
    );
    const raw = /** @type {any} */ (db2.prepare('SELECT totp_secret FROM admins WHERE id = ?').get(admin.id)).totp_secret;
    assert.equal(raw, 'NOTSEALED', 'left exactly as it was, not sealed, dropped or regenerated');
    db2.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('reseal refuses to start (ConfigError naming the row) when a sealed secret exists and SECRETS_KEY is missing', () => {
  const db = new Database(':memory:');
  const admins = new AdminStore(db, new TotpKeyring({ current: key1 }));
  const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
  admins.setTotpSecret(admin.id, 'SEALED', 1000);
  assert.throws(
    () => AdminStore.reseal(db, null),
    (/** @type {any} */ e) => e instanceof ConfigError && /SECRETS_KEY/.test(e.message) && e.message.includes(admin.id),
  );
});

test('reseal is a no-op (no ConfigError even without a keyring) when no admin has a TOTP secret', () => {
  const db = new Database(':memory:');
  assert.equal(AdminStore.reseal(db, null), 0, 'a fresh install with zero TOTP rows never demands SECRETS_KEY');
});

/** A half-finished sign-in. @param {Database} db @param {string} adminId */
const pendingSession = (db, adminId) => new SessionStore(db).create({ adminId, ttlMs: 60_000, totpPending: true, ip: null, userAgent: null }).session;

test('a totp_secret that is not a sealed value fails the TOTP step with TOTP_SECRET_CORRUPT, never verifies as a secret', () => {
  const db = new Database(':memory:');
  const keyring = new TotpKeyring({ current: key1 });
  const admin = new AdminStore(db, keyring).create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
  db.prepare('UPDATE admins SET totp_secret = ?, totp_enabled_at = ? WHERE id = ?').run('PLAINVALUE', 500, admin.id);

  const auth = fullAuth(db, keyring);
  const code = Totp.code('PLAINVALUE', Math.floor(Date.now() / 1000 / 30));
  const session = pendingSession(db, admin.id);
  assert.throws(
    () => auth.completeTotp(session, code, { ip: null, userAgent: null }),
    (/** @type {any} */ err) => err.code === 'TOTP_SECRET_CORRUPT' && err.statusCode === 500,
  );
});

test('a secret sealed under an unconfigured key fails the TOTP step with TOTP_SECRET_CORRUPT, not a raw error', () => {
  const db = new Database(':memory:');
  const admins = new AdminStore(db, new TotpKeyring({ current: randomBytes(32) }));
  const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
  admins.setTotpSecret(admin.id, 'OTHERKEY', 1000);
  admins.enableTotp(admin.id, 1000);

  const auth = fullAuth(db, new TotpKeyring({ current: key1 }));
  const session = pendingSession(db, admin.id);
  assert.throws(
    () => auth.completeTotp(session, '123456', { ip: null, userAgent: null }),
    (/** @type {any} */ err) => err.code === 'TOTP_SECRET_CORRUPT' && err.statusCode === 500,
  );
});

test('a sealed secret throws TOTP_UNAVAILABLE (not a wrong-code failure) when the keyring is missing', () => {
  const db = new Database(':memory:');
  const keyring = new TotpKeyring({ current: key1 });
  const admins = new AdminStore(db, keyring);
  const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
  admins.setTotpSecret(admin.id, 'REALSECRET', 1000);
  admins.enableTotp(admin.id, 1000);

  const authNoKeyring = fullAuth(db, null);
  const session = pendingSession(db, admin.id);
  assert.throws(
    () => authNoKeyring.completeTotp(session, '123456', { ip: null, userAgent: null }),
    (/** @type {any} */ err) => err.code === 'TOTP_UNAVAILABLE' && err.statusCode === 503,
  );
});

test('enrolment refuses (TOTP_UNAVAILABLE, nothing written) when SECRETS_KEY is not configured', () => {
  const db = new Database(':memory:');
  const admins = new AdminStore(db, null);
  const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
  const auth = fullAuth(db, null);
  assert.throws(
    () => auth.startTotp(admin),
    (/** @type {any} */ err) => err.code === 'TOTP_UNAVAILABLE',
  );
  assert.equal(admins.byId(admin.id)?.totp_secret, null, 'nothing was written');
});

test('the raw database file never contains the plaintext secret after sealing (no leakage into backups either, same file)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-totp-leak-'));
  const path = join(dir, 'console.db');
  try {
    const db = new Database(path);
    const keyring = new TotpKeyring({ current: key1 });
    const admins = new AdminStore(db, keyring);
    const admin = admins.create({ username: 'a', name: 'A', passwordHash: 'h', role: 'admin' }, 1000);
    const auth = fullAuth(db, keyring);
    const { secret } = auth.startTotp(admin);
    db.close();

    const bytes = readFileSync(path);
    assert.equal(bytes.includes(secret), false, 'the plaintext secret does not appear anywhere in the database file, including any WAL/page slack captured by a raw file read');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
