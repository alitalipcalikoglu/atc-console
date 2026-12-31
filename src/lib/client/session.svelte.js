import { goto } from '$app/navigation';
import { browser } from '$app/env';
import { getContext, setContext } from 'svelte';
import { api } from './api.js';

const SESSION_CONTEXT = Symbol('console-session');

/**
 * Who is signed in. Loaded once at start; kept in sync by login/logout and by 401s.
 * @typedef {{ id: string, username: string, name: string, role: 'admin'|'viewer', services: string[]|null, totpEnabled: boolean, lastLoginAt: string|null }} Admin
 */
export class Session {
  /** @param {{ admin: Admin|null, totpPending: boolean }} initial */
  constructor(initial) {
    /** @type {Admin|null} */
    this.admin = $state(initial.admin);
    this.totpPending = $state(initial.totpPending);
    this.loaded = $state(true);
    /** True while the sign-out confirmation is open; the Shell renders it. */
    this.logoutPending = $state(false);
    if (browser) {
      api.onUnauthenticated = (code) => {
        if (code === 'TOTP_REQUIRED') { this.totpPending = true; this.admin = null; } else { this.admin = null; }
        void goto('/login', { replace: true, refreshAll: true });
      };
    }
  }

  get isAdmin() { return this.admin?.role === 'admin'; }

  /** Accounts are managed only by administrators with access to every service. */
  get canManageAdmins() { return this.isAdmin && !this.admin?.services; }

  /** @param {{ admin: Admin|null, totpPending: boolean }} next */
  sync(next) {
    this.admin = next.admin;
    this.totpPending = next.totpPending;
  }

  /** @param {string} username @param {string} password */
  async login(username, password) {
    const r = /** @type {{ totpRequired: boolean, admin: Admin|null }} */ (await api.post('/session/login', { username, password }));
    this.totpPending = r.totpRequired;
    this.admin = r.admin;
    return r;
  }

  /** @param {string} code */
  async completeTotp(code) {
    const r = /** @type {{ admin: Admin }} */ (await api.post('/session/totp', { code }));
    this.admin = r.admin;
    this.totpPending = false;
  }

  /** Ask before signing out; every sign-out button calls this, never `logout()` directly. */
  requestLogout() { this.logoutPending = true; }

  /**
   * Signed out here only once the server ended the session: after a failure the cookie still works, and
   * a sign-in page would tell the person otherwise. A session that is gone already counts as ended.
   */
  async logout() {
    try { await api.post('/session/logout'); } catch (error) { if (this.admin) throw error; }
    this.admin = null;
    this.totpPending = false;
    this.logoutPending = false;
  }

  /**
   * Leaves a sign-in that stopped at the second factor. Nothing is signed in yet, so there is nothing to
   * confirm; the half-finished session is dropped on the server too.
   */
  async abandonSignIn() {
    try { await api.post('/session/logout'); } finally { this.admin = null; this.totpPending = false; }
  }

  /** Refresh the profile after account changes. */
  async refresh() {
    const r = /** @type {{ admin: Admin|null }} */ (await api.get('/session', { quiet401: true }));
    this.admin = r.admin;
  }
}

/** @param {() => { admin: Admin|null, totpPending: boolean }} initial */
export const provideSession = (initial) => {
  const session = new Session(initial());
  setContext(SESSION_CONTEXT, session);
  return session;
};

export const useSession = () => {
  const session = getContext(SESSION_CONTEXT);
  if (!(session instanceof Session)) throw new Error('session context is unavailable');
  return session;
};
