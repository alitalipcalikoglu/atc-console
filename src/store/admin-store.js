import { Ids } from '@atc-web/atc-service-core/ids';
import { ConfigError } from '@atc-web/atc-service-core/config';

/** @typedef {import('../db.js').Database} Database */
/** @typedef {import('../types.js').AdminRow} AdminRow */
/** @typedef {import('../types.js').Role} Role */
/** @typedef {import('../crypto/totp-keyring.js').TotpKeyring} TotpKeyring */

/** Console administrator accounts. */
export class AdminStore {
  static COLUMNS = 'id, username, name, password_hash, role, status, totp_secret, totp_enabled_at, failed_logins, locked_until, created_at, updated_at, last_login_at, services';

  /**
   * @param {Database} db
   * @param {TotpKeyring|null} [keyring] Seals `totp_secret` on write with the current key. `null`
   *   when `SECRETS_KEY` is not configured — {@link setTotpSecret} then refuses: a TOTP secret is
   *   only ever stored sealed.
   */
  constructor(db, keyring = null) {
    this.keyring = keyring;
    const C = AdminStore.COLUMNS;
    this.stmt = {
      insert: db.prepare(`INSERT INTO admins (id, username, name, password_hash, role, services, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
      setServices: db.prepare(`UPDATE admins SET services = ?, updated_at = ? WHERE id = ?`),
      byId: db.prepare(`SELECT ${C} FROM admins WHERE id = ?`),
      byUsername: db.prepare(`SELECT ${C} FROM admins WHERE username = ?`),
      all: db.prepare(`SELECT ${C} FROM admins ORDER BY created_at`),
      count: db.prepare(`SELECT COUNT(*) AS n FROM admins WHERE role = 'admin' AND status = 'active'`),
      setPassword: db.prepare(`UPDATE admins SET password_hash = ?, failed_logins = 0, locked_until = NULL, updated_at = ? WHERE id = ?`),
      setRole: db.prepare(`UPDATE admins SET role = ?, updated_at = ? WHERE id = ?`),
      setStatus: db.prepare(`UPDATE admins SET status = ?, updated_at = ? WHERE id = ?`),
      setName: db.prepare(`UPDATE admins SET name = ?, updated_at = ? WHERE id = ?`),
      setTotpSecret: db.prepare(`UPDATE admins SET totp_secret = ?, totp_enabled_at = NULL, updated_at = ? WHERE id = ?`),
      enableTotp: db.prepare(`UPDATE admins SET totp_enabled_at = ?, updated_at = ? WHERE id = ? AND totp_secret IS NOT NULL`),
      disableTotp: db.prepare(`UPDATE admins SET totp_secret = NULL, totp_enabled_at = NULL, updated_at = ? WHERE id = ?`),
      // An expired lock starts the count again, otherwise one typo after it would lock for another period.
      loginFailed: db.prepare(`
        UPDATE admins SET
          failed_logins = CASE WHEN locked_until <= ?3 THEN 1 ELSE failed_logins + 1 END,
          locked_until = CASE
            WHEN (CASE WHEN locked_until <= ?3 THEN 1 ELSE failed_logins + 1 END) >= ?1 THEN ?2
            WHEN locked_until <= ?3 THEN NULL
            ELSE locked_until END,
          updated_at = ?3
        WHERE id = ?4 RETURNING failed_logins, locked_until`),
      unlock: db.prepare(`UPDATE admins SET failed_logins = 0, locked_until = NULL, updated_at = ? WHERE id = ?`),
      loginSucceeded: db.prepare(`UPDATE admins SET failed_logins = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?`),
      remove: db.prepare(`DELETE FROM admins WHERE id = ?`),
    };
  }

  /** @param {string} username */
  static normalizeUsername(username) {
    return username.trim().toLowerCase();
  }

  /**
   * Start-up key rotation pass, safe and idempotent to call on every start. Every `totp_secret` is
   * a sealed value; a row sealed under the previous key (a `SECRETS_KEY` rotation in progress) is
   * opened and resealed under the current key. A row already under the current key is left
   * untouched, so a second run is a no-op.
   *
   * All or nothing: every row that needs it is resealed in one transaction, or (any row fails to
   * open) none is — the next start retries in full.
   *
   * Refuses to start (`ConfigError`, naming the rows) when a row needs resealing but `keyring` is
   * `null`, or a row cannot be opened with the configured keys (sealed under a key that is neither
   * `SECRETS_KEY` nor `SECRETS_PREVIOUS_KEY`, tampered, or not a sealed value at all). The service
   * never keeps serving, regenerates or drops a secret it cannot read.
   * @param {Database} db
   * @param {TotpKeyring|null} keyring
   * @returns {number} rows resealed
   */
  static reseal(db, keyring) {
    const rows = /** @type {{ id: string, totp_secret: string }[]} */ (
      db.prepare(`SELECT id, totp_secret FROM admins WHERE totp_secret IS NOT NULL`).all()
    );
    const needsReseal = rows.filter((r) => !(keyring && keyring.isCurrent(r.totp_secret)));
    if (needsReseal.length === 0) return 0;
    if (!keyring) {
      throw new ConfigError(
        `SECRETS_KEY is required: ${needsReseal.length} admin(s) have a sealed TOTP secret (${needsReseal.map((r) => r.id).join(', ')}) — ` +
        'set SECRETS_KEY to the key that sealed them and restart.',
      );
    }
    /** @type {{ id: string, sealed: string }[]} */
    const resealedRows = [];
    /** @type {string[]} */
    const failed = [];
    for (const row of needsReseal) {
      try {
        resealedRows.push({ id: row.id, sealed: keyring.seal(keyring.open(row.totp_secret)) });
      } catch {
        failed.push(row.id);
      }
    }
    if (failed.length > 0) {
      throw new ConfigError(
        `cannot reseal ${failed.length} TOTP secret(s) to the current key (${failed.join(', ')}) — they do not open with ` +
        'SECRETS_KEY or SECRETS_PREVIOUS_KEY. Set SECRETS_PREVIOUS_KEY to whichever key last sealed them, ' +
        'restart to complete the reseal, then it can be removed.',
      );
    }
    const update = db.prepare(`UPDATE admins SET totp_secret = ? WHERE id = ?`);
    db.transaction(() => {
      for (const { id, sealed } of resealedRows) update.run(sealed, id);
    });
    return resealedRows.length;
  }

  /**
   * @param {{ username: string, name: string, passwordHash: string, role: Role, services?: string[]|null }} a
   * @param {number} [now]
   * @returns {AdminRow}
   */
  create(a, now = Date.now()) {
    const id = Ids.create('adm');
    this.stmt.insert.run(id, AdminStore.normalizeUsername(a.username), a.name.trim(), a.passwordHash, a.role, a.services ? JSON.stringify(a.services) : null, now, now);
    return /** @type {AdminRow} */ (this.stmt.byId.get(id));
  }

  /** @param {string} id */
  byId(id) {
    return /** @type {AdminRow|undefined} */ (this.stmt.byId.get(id));
  }

  /** @param {string} username */
  byUsername(username) {
    return /** @type {AdminRow|undefined} */ (this.stmt.byUsername.get(AdminStore.normalizeUsername(username)));
  }

  /** @returns {AdminRow[]} */
  all() {
    return /** @type {AdminRow[]} */ (this.stmt.all.all());
  }

  /** Number of active administrators; the console refuses to drop below one. */
  activeAdminCount() {
    return /** @type {{ n: number }} */ (this.stmt.count.get()).n;
  }

  /** @param {string} id @param {string} hash @param {number} [now] */
  setPassword(id, hash, now = Date.now()) {
    this.stmt.setPassword.run(hash, now, id);
  }

  /** @param {string} id @param {string[]|null} services @param {number} [now] */
  setServices(id, services, now = Date.now()) {
    this.stmt.setServices.run(services ? JSON.stringify(services) : null, now, id);
  }

  /** @param {string} id @param {Role} role @param {number} [now] */
  setRole(id, role, now = Date.now()) {
    this.stmt.setRole.run(role, now, id);
  }

  /** @param {string} id @param {'active'|'disabled'} status @param {number} [now] */
  setStatus(id, status, now = Date.now()) {
    this.stmt.setStatus.run(status, now, id);
  }

  /** @param {string} id @param {string} name @param {number} [now] */
  setName(id, name, now = Date.now()) {
    this.stmt.setName.run(name.trim(), now, id);
  }

  /**
   * Start enrolment: seal and store the secret, not yet enabled.
   * @param {string} id @param {string} secret @param {number} [now]
   */
  setTotpSecret(id, secret, now = Date.now()) {
    // Defensive: the domain layer (ConsoleAuth.startTotp) checks this first and throws a proper
    // ConsoleError before ever reaching here — this is a bug-catcher, not an expected user-facing path.
    if (!this.keyring) throw new Error('AdminStore.setTotpSecret requires a TotpKeyring (SECRETS_KEY)');
    this.stmt.setTotpSecret.run(this.keyring.seal(secret), now, id);
  }

  /** @param {string} id @param {number} [now] */
  enableTotp(id, now = Date.now()) {
    return this.stmt.enableTotp.run(now, now, id).changes === 1;
  }

  /** @param {string} id @param {number} [now] */
  disableTotp(id, now = Date.now()) {
    this.stmt.disableTotp.run(now, id);
  }

  /**
   * @param {string} id
   * @param {{ maxFailures: number, lockoutMs: number, now?: number }} o
   * @returns {{ failed_logins: number, locked_until: number|null }}
   */
  recordLoginFailure(id, { maxFailures, lockoutMs, now = Date.now() }) {
    return /** @type {{ failed_logins: number, locked_until: number|null }[]} */ (this.stmt.loginFailed.all(maxFailures, now + lockoutMs, now, id))[0];
  }

  /** @param {string} id @param {number} [now] */
  recordLoginSuccess(id, now = Date.now()) {
    this.stmt.loginSucceeded.run(now, now, id);
  }

  /** Lifts a lockout; the last sign-in stays as it was. @param {string} id @param {number} [now] */
  unlock(id, now = Date.now()) {
    this.stmt.unlock.run(now, id);
  }

  /** @param {string} id */
  remove(id) {
    return this.stmt.remove.run(id).changes === 1;
  }
}
