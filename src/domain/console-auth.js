import { Totp } from '../crypto/totp.js';
/** @import { AdminStore } from '../store/admin-store.js' */
import { ConsoleError } from './errors.js';

/** @typedef {import('../crypto/totp-keyring.js').TotpKeyring} TotpKeyring */

/** @typedef {import('../types.js').AdminRow} AdminRow */
/** @typedef {import('../types.js').SessionRow} SessionRow */
/** @typedef {import('../store/session-store.js').SessionStore} SessionStore */
/** @typedef {import('../store/audit-store.js').AuditStore} AuditStore */
/** @typedef {import('../crypto/password.js').PasswordHasher} PasswordHasher */
/** @typedef {import('../types.js').Logger} Logger */

/** @typedef {{ ip: string|null, userAgent: string|null }} Ctx */

/**
 * Console sign-in, sessions and second factor. Sessions are server-side; the browser only holds
 * an opaque cookie token.
 */
export class ConsoleAuth {
  static DUMMY_HASH = 'scrypt$14$8$1$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  /** A session that passed the password but not the second step lives this long; the full lifetime starts once the code is accepted. */
  static PENDING_TOTP_TTL_MS = 5 * 60_000;

  /**
   * @param {object} deps
   * @param {AdminStore} deps.admins
   * @param {SessionStore} deps.sessions
   * @param {AuditStore} deps.audit
   * @param {PasswordHasher} deps.hasher
   * @param {TotpKeyring|null} deps.keyring
   *   Opens a sealed `totp_secret` for verification (current key, or previous during a rotation).
   *   `null` when `SECRETS_KEY` is not configured — enrolment and the TOTP step then throw
   *   `TOTP_UNAVAILABLE` instead of silently failing as a wrong code.
   * @param {Logger} deps.log
   * @param {{ sessionTtlMs: number, sessionIdleMs: number, loginMaxFailures: number, lockoutMs: number, totpIssuer: string }} deps.options
   * @param {() => number} [deps.now]
   */
  constructor({ admins, sessions, audit, hasher, keyring, log, options, now = Date.now }) {
    this.admins = admins;
    this.sessions = sessions;
    this.audit = audit;
    this.hasher = hasher;
    this.keyring = keyring;
    this.log = log;
    this.options = options;
    this.now = now;
  }

  /**
   * The TOTP secret for verification, opened from its sealed column value (current key, or previous
   * during a rotation). A value that does not open with the configured keys — not a sealed value,
   * an unknown key, or a tampered one — is `TOTP_SECRET_CORRUPT`, never treated as a usable secret.
   * @param {AdminRow} admin @returns {string|null}
   */
  #totpSecret(admin) {
    const raw = admin.totp_secret;
    if (raw === null) return null;
    if (!this.keyring) throw new ConsoleError('TOTP_UNAVAILABLE', 'SECRETS_KEY is required to verify this account\'s two-factor code, but is not configured');
    try {
      return this.keyring.open(raw);
    } catch {
      throw new ConsoleError('TOTP_SECRET_CORRUPT', 'stored TOTP secret does not open with the configured keys');
    }
  }

  /**
   * Password step. Returns a session cookie token; `totpRequired` tells the UI to ask for a code
   * before the session becomes usable.
   * @param {{ username: string, password: string }} input
   * @param {Ctx} ctx
   * @returns {Promise<{ token: string, totpRequired: boolean, admin: AdminRow }>}
   */
  async login(input, ctx) {
    const found = this.admins.byUsername(input.username);
    const matches = await this.hasher.verify(input.password, found?.password_hash ?? ConsoleAuth.DUMMY_HASH);
    // Hashing takes a while: a lockout, a disabled account or a new password that arrived meanwhile counts.
    const now = this.now();
    const admin = found && this.admins.byId(found.id);
    const ok = matches && admin?.password_hash === found?.password_hash;
    if (!admin) {
      this.audit.record({ action: 'login.failed', ip: ctx.ip, meta: { reason: 'unknown_username' } }, now);
      throw new ConsoleError('INVALID_CREDENTIALS', 'username or password is incorrect');
    }
    this.#assertNotLocked(admin, ctx, 'login.failed', now);
    if (!ok) {
      this.#countFailure(admin, ctx, 'login.failed', 'bad_password');
      throw new ConsoleError('INVALID_CREDENTIALS', 'username or password is incorrect');
    }
    if (admin.status === 'disabled') {
      this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'login.failed', ip: ctx.ip, meta: { reason: 'disabled' } }, now);
      throw new ConsoleError('ACCOUNT_DISABLED', 'account is disabled');
    }
    const totpRequired = admin.totp_enabled_at !== null;
    const ttlMs = totpRequired ? Math.min(ConsoleAuth.PENDING_TOTP_TTL_MS, this.options.sessionTtlMs) : this.options.sessionTtlMs;
    const { token } = this.sessions.create({ adminId: admin.id, ttlMs, totpPending: totpRequired, ip: ctx.ip, userAgent: ctx.userAgent }, now);
    if (!totpRequired) {
      this.admins.recordLoginSuccess(admin.id, now);
      this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'login.succeeded', ip: ctx.ip }, now);
    }
    return { token, totpRequired, admin: /** @type {AdminRow} */ (this.admins.byId(admin.id)) };
  }

  /**
   * Second step for admins with TOTP enabled. The lockout belongs to the account, not to the pending
   * session: every open one is refused while the account is locked, and reaching the limit ends them all.
   * @param {SessionRow} session  Pending session resolved from the cookie.
   * @param {string} code
   * @param {Ctx} ctx
   */
  completeTotp(session, code, ctx) {
    const now = this.now();
    // The caller resolved the session before it read the request body; a lockout may have ended it since.
    const live = this.sessions.byId(session.id);
    if (!live || live.expires_at <= now) throw new ConsoleError('UNAUTHENTICATED', 'sign in first');
    const admin = this.admins.byId(live.admin_id);
    if (!admin || !admin.totp_secret || live.totp_pending !== 1) throw new ConsoleError('INVALID_TOTP', 'no second factor pending');
    this.#assertNotLocked(admin, ctx, 'login.failed', now);
    const step = Totp.verify(/** @type {string} */ (this.#totpSecret(admin)), code, now);
    if (step === null || !this.sessions.claimTotpStep(admin.id, step)) {
      const lockedUntil = this.#countFailure(admin, ctx, 'login.failed', 'bad_totp');
      if (lockedUntil !== null) throw ConsoleAuth.#locked(lockedUntil, now);
      throw new ConsoleError('INVALID_TOTP', 'code is incorrect');
    }
    this.sessions.completeTotp(session.id, now, now + this.options.sessionTtlMs);
    this.admins.recordLoginSuccess(admin.id, now);
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'login.succeeded', ip: ctx.ip, meta: { totp: true } }, now);
  }

  /**
   * Resolve a cookie token to a live session and its admin. Applies idle and absolute expiry.
   * @param {string|undefined} token
   * @returns {{ admin: AdminRow, session: SessionRow }|null}
   */
  resolve(token) {
    if (!token) return null;
    const session = this.sessions.byToken(token);
    if (!session) return null;
    const now = this.now();
    if (session.expires_at <= now || session.last_seen_at + this.options.sessionIdleMs <= now) {
      this.sessions.remove(session.id);
      return null;
    }
    const admin = this.admins.byId(session.admin_id);
    if (!admin || admin.status !== 'active') {
      this.sessions.remove(session.id);
      return null;
    }
    if (now - session.last_seen_at > 60_000) this.sessions.touch(session.id, now);
    return { admin, session };
  }

  /**
   * @param {SessionRow} session
   * @param {AdminRow} admin
   * @param {Ctx} ctx
   */
  logout(session, admin, ctx) {
    if (this.sessions.remove(session.id)) this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'logout', ip: ctx.ip }, this.now());
  }

  /** @param {AdminRow} admin @param {SessionRow} session */
  listSessions(admin, session) {
    const now = this.now();
    return this.sessions.forAdmin(admin.id, now, now - this.options.sessionIdleMs).map((s) => ({ id: s.id, current: s.id === session.id, createdAt: s.created_at, lastSeenAt: s.last_seen_at, ip: s.ip, userAgent: s.user_agent }));
  }

  /** @param {AdminRow} admin @param {SessionRow} keep @param {Ctx} ctx */
  logoutOthers(admin, keep, ctx) {
    const n = this.sessions.removeOthers(admin.id, keep.id);
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'sessions.revoked_others', ip: ctx.ip, meta: { count: n } }, this.now());
    return n;
  }

  /**
   * Re-checking the signed-in admin's own password (password change, turning two-factor off) shares the
   * sign-in lockout, so a stolen session cannot be used to guess the password: a locked account is refused
   * and every wrong password counts and is recorded.
   * @param {AdminRow} admin @param {string} password @param {Ctx} ctx @param {string} action
   */
  async #verifyOwnPassword(admin, password, ctx, action) {
    const ok = await this.hasher.verify(password, admin.password_hash);
    const fresh = this.admins.byId(admin.id);
    if (!fresh) throw new ConsoleError('UNAUTHENTICATED', 'sign in required');
    this.#assertNotLocked(fresh, ctx, action, this.now());
    if (!ok) {
      this.#countFailure(admin, ctx, action, 'bad_password');
      throw new ConsoleError('INVALID_CREDENTIALS', 'password is incorrect');
    }
  }

  /** @param {number} until @param {number} now */
  static #locked(until, now) {
    return new ConsoleError('ACCOUNT_LOCKED', 'too many failed attempts, try again later', { retryAfterSec: Math.ceil((until - now) / 1000) });
  }

  /** @param {AdminRow} admin A row read after the last `await`. @param {Ctx} ctx @param {string} action @param {number} now */
  #assertNotLocked(admin, ctx, action, now) {
    if (admin.locked_until === null || admin.locked_until <= now) return;
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action, ip: ctx.ip, meta: { reason: 'locked' } }, now);
    throw ConsoleAuth.#locked(admin.locked_until, now);
  }

  /**
   * One wrong password or code, counted on the account whichever session it came through. Reaching the
   * limit locks the account and ends its half-finished sign-ins.
   * @param {AdminRow} admin @param {Ctx} ctx @param {string} action @param {string} reason
   * @returns {number|null} Locked until, when this failure reached the limit.
   */
  #countFailure(admin, ctx, action, reason) {
    const now = this.now();
    const r = this.admins.recordLoginFailure(admin.id, { maxFailures: this.options.loginMaxFailures, lockoutMs: this.options.lockoutMs, now });
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action, ip: ctx.ip, meta: { reason, failures: r.failed_logins } }, now);
    if (r.failed_logins < this.options.loginMaxFailures) return null;
    this.sessions.removePending(admin.id);
    return r.locked_until;
  }

  /**
   * @param {AdminRow} admin
   * @param {SessionRow} session
   * @param {{ currentPassword: string, newPassword: string }} input
   * @param {Ctx} ctx
   */
  async changePassword(admin, session, input, ctx) {
    await this.#verifyOwnPassword(admin, input.currentPassword, ctx, 'password.change_failed');
    ConsoleAuth.assertPassword(input.newPassword);
    this.admins.setPassword(admin.id, await this.hasher.hash(input.newPassword), this.now());
    this.sessions.removeOthers(admin.id, session.id);
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'password.changed', ip: ctx.ip }, this.now());
  }

  /**
   * Begin TOTP enrolment: a new secret, not yet enforced until {@link confirmTotp}.
   * @param {AdminRow} admin
   */
  startTotp(admin) {
    if (admin.totp_enabled_at !== null) throw new ConsoleError('CONFLICT', 'two-factor authentication is already enabled');
    if (!this.keyring) throw new ConsoleError('TOTP_UNAVAILABLE', 'SECRETS_KEY is required to enrol two-factor authentication, but is not configured');
    const secret = Totp.generateSecret();
    this.admins.setTotpSecret(admin.id, secret, this.now());
    return { secret, uri: Totp.uri({ secret, account: admin.username, issuer: this.options.totpIssuer }) };
  }

  /**
   * @param {AdminRow} admin
   * @param {string} code
   * @param {Ctx} ctx
   */
  confirmTotp(admin, code, ctx) {
    const fresh = /** @type {AdminRow} */ (this.admins.byId(admin.id));
    if (!fresh.totp_secret || fresh.totp_enabled_at !== null) throw new ConsoleError('CONFLICT', 'no enrolment in progress');
    const step = Totp.verify(/** @type {string} */ (this.#totpSecret(fresh)), code, this.now());
    if (step === null || !this.sessions.claimTotpStep(admin.id, step)) throw new ConsoleError('INVALID_TOTP', 'code is incorrect');
    this.admins.enableTotp(admin.id, this.now());
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'totp.enabled', ip: ctx.ip }, this.now());
  }

  /**
   * Disabling needs the current password and a valid code.
   * @param {AdminRow} admin
   * @param {{ password: string, code: string }} input
   * @param {Ctx} ctx
   */
  async disableTotp(admin, input, ctx) {
    await this.#verifyOwnPassword(admin, input.password, ctx, 'totp.disable_failed');
    if (!admin.totp_secret || admin.totp_enabled_at === null) throw new ConsoleError('CONFLICT', 'two-factor authentication is not enabled');
    const step = Totp.verify(/** @type {string} */ (this.#totpSecret(admin)), input.code, this.now());
    // A code already used (sign-in, enrolment) in the same step is refused here too, so a captured code cannot turn the factor off.
    if (step === null || !this.sessions.claimTotpStep(admin.id, step)) { this.#countFailure(admin, ctx, 'totp.disable_failed', 'bad_totp'); throw new ConsoleError('INVALID_TOTP', 'code is incorrect'); }
    this.admins.disableTotp(admin.id, this.now());
    this.audit.record({ adminId: admin.id, adminUsername: admin.username, action: 'totp.disabled', ip: ctx.ip }, this.now());
  }

  /**
   * The only password rules: present, and not absurdly long (bounds the hashing cost).
   * @param {string} password
   */
  static assertPassword(password) {
    const problems = [];
    if (password.length === 0) problems.push('must not be empty');
    if (password.length > 256) problems.push('must be at most 256 characters');
    if (problems.length) throw new ConsoleError('WEAK_PASSWORD', `password ${problems.join('; ')}`, { problems });
  }
}
