import { PrometheusText, ServiceClient } from './client.js';

/** Typed wrapper over the auth API. */
export class AuthClient extends ServiceClient {
  /** @param {{ limit?: number, cursor?: string, email?: string, q?: string }} q */
  listUsers(q) {
    const p = new URLSearchParams();
    if (q.email) p.set('email', q.email);
    if (q.q) p.set('q', q.q);
    if (q.limit) p.set('limit', String(q.limit));
    if (q.cursor) p.set('cursor', q.cursor);
    return this.json('GET', `/v1/users?${p}`);
  }

  /** @param {string} id */
  getUser(id) {
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}`);
  }

  /** @param {{ email: string, password: string, name?: string|null }} body */
  createUser(body) {
    return this.json('POST', '/v1/users', { body });
  }

  /** @param {string} id @param {{ name?: string|null, email?: string, status?: 'active'|'disabled', mustChangePassword?: boolean }} patch */
  patchUser(id, patch) {
    return this.json('PATCH', `/v1/users/${encodeURIComponent(id)}`, { body: patch });
  }

  /** @param {string} id */
  exportUser(id) {
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}/export`);
  }

  /** Lift an account lockout and every address lock now (admin key). @param {string} id */
  unlock(id) {
    return this.json('POST', `/v1/users/${encodeURIComponent(id)}/unlock`);
  }

  /** Remembered devices (browsers that may skip the second factor). @param {string} id */
  devices(id) {
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}/devices`);
  }

  /** @param {string} id @param {string} did */
  forgetDevice(id, did) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/devices/${encodeURIComponent(did)}`);
  }

  /** @param {string} id */
  forgetAllDevices(id) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/devices`);
  }

  /** @param {string} id */
  passkeys(id) {
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}/passkeys`);
  }

  /** @param {string} id @param {string} pkid */
  removePasskey(id, pkid) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/passkeys/${encodeURIComponent(pkid)}`);
  }

  /** Remove a user's MFA (lost device). @param {string} id */
  resetMfa(id) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/mfa`);
  }

  /** @param {string} id */
  anonymizeUser(id) {
    return this.json('POST', `/v1/users/${encodeURIComponent(id)}/anonymize`);
  }

  /** @param {string} id */
  deleteUser(id) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}`);
  }

  /** @param {string} id */
  sessions(id) {
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}/sessions`);
  }

  /** @param {string} id @param {string} sid */
  revokeSession(id, sid) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sid)}`);
  }

  /** @param {string} id */
  revokeAllSessions(id) {
    return this.json('DELETE', `/v1/users/${encodeURIComponent(id)}/sessions`);
  }

  /** @param {string} id @param {{ limit?: number, cursor?: string }} q */
  events(id, q) {
    const p = new URLSearchParams();
    if (q.limit) p.set('limit', String(q.limit));
    if (q.cursor) p.set('cursor', q.cursor);
    return this.json('GET', `/v1/users/${encodeURIComponent(id)}/events?${p}`);
  }

  /** @param {string} email */
  resendVerification(email) {
    return this.json('POST', '/v1/auth/verify-email/resend', { body: { email } });
  }

  /** @param {string} email */
  forgotPassword(email) {
    return this.json('POST', '/v1/auth/password/forgot', { body: { email } });
  }

  jwks() {
    return this.json('GET', '/.well-known/jwks.json', { auth: 'none' });
  }

  async summary() {
    const s = await this.metricsSamples();
    if (!s) return null;
    return {
      activeUsers: PrometheusText.value(s, 'auth_users', { status: 'active' }),
      disabledUsers: PrometheusText.value(s, 'auth_users', { status: 'disabled' }),
      activeSessions: PrometheusText.value(s, 'auth_sessions_active'),
      uptimeSec: PrometheusText.value(s, 'auth_process_uptime_seconds'),
    };
  }
}
