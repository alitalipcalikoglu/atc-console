<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { FormValidation } from '#lib/client/validation.js';
  import Page from '#lib/components/Page.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  /** @type {HTMLFormElement|undefined} */
  let disableForm = $state();
  import { theme } from '#lib/client/theme.svelte.js';
  import { i18n, t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  import { QrCode } from '#lib/client/qr.js';
  import { PasswordHint } from '#lib/client/password-hint.js';
  import { invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  const failure = new DialogError();
  const sessions = new Resource(() => api.get('/me/sessions'));
  $effect(() => { sessions.load(); });
  let busy = $state(false);
  let cur = $state(''); let next = $state('');
  /** @type {{ secret: string, uri: string, svg: string }|null} */ let enrol = $state(null);
  let code = $state('');
  let confirmDisable = $state(false);
  let disableOpen = $state(false); let dPassword = $state(''); let dCode = $state('');
  /** @param {SubmitEvent} e */
  async function changePassword(e) {
    e.preventDefault(); busy = true;
    try { await api.post('/me/password', { currentPassword: cur, newPassword: next }); toasts.ok(t('account.passwordChanged')); cur = next = ''; sessions.load(); } catch (err) { failure.show(err); } finally { busy = false; }
  }
  async function startTotp() {
    busy = true;
    try { const r = /** @type {{ secret: string, uri: string }} */ (await api.post('/me/totp/start')); enrol = { ...r, svg: new QrCode(r.uri).toSvg({ margin: 2 }) }; code = ''; } catch (err) { failure.show(err); } finally { busy = false; }
  }
  /** @param {SubmitEvent} e */
  async function confirmTotp(e) {
    e.preventDefault(); busy = true;
    try { await api.post('/me/totp/confirm', { code: code.trim() }); toasts.ok(t('account.totpEnabled')); enrol = null; await session.refresh(); await invalidateAll(); } catch (err) { failure.show(err); code = ''; } finally { busy = false; }
  }
  async function disableTotp() {
    busy = true;
    try { await api.post('/me/totp/disable', { password: dPassword, code: dCode.trim() }); toasts.ok(t('account.totpDisabled')); disableOpen = false; dPassword = dCode = ''; await session.refresh(); } catch (err) { failure.show(err); } finally { busy = false; confirmDisable = false; }
  }
  let othersOpen = $state(false);
  async function logoutOthers() { busy = true; try { const r = /** @type {{ revoked: number }} */ (await api.post('/me/sessions/logout-others')); toasts.ok(t('account.loggedOutOthers', { n: r.revoked })); othersOpen = false; sessions.load(); } catch (err) { failure.show(err); } finally { busy = false; } }
  const items = $derived(/** @type {any} */ (sessions.data)?.items ?? []);
  const MODES = /** @type {const} */ (['system', 'light', 'dark']);
</script>

<Page help={t('help.page.account')} title={t('account.title')} desc={t('account.desc')}>
  {#if page.data.mustEnrol}<p class="small warn-text" role="alert">{t('account.totpRequiredNote')}</p>{/if}
  {#snippet actions()}<button class="btn" onclick={() => session.requestLogout()}><Icon name="logout" size={16} /> {t('account.logout')}</button>{/snippet}
  <div class="two">
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row toolbar"><div class="avatar">{session.admin?.username.slice(0, 1).toUpperCase()}</div><div class="grow"><div class="who">{session.admin?.name}</div><div class="small muted mono truncate">{session.admin?.username}</div></div><span class="badge {session.isAdmin ? 'info' : ''}">{t(`admins.${session.admin?.role}`)}</span></div>
        <div class="row wrap prefs">
          <div class="field"><span class="small group-label">{t('account.theme')}<HelpTip text={t('help.account.theme')} /></span><div class="seg">{#each MODES as m (m)}<button aria-pressed={theme.mode === m} onclick={() => theme.set(m)}>{t(`account.theme${m[0].toUpperCase()}${m.slice(1)}`)}</button>{/each}</div></div>
          <div class="field"><span class="small group-label">{t('account.language')}<HelpTip text={t('help.account.language')} /></span><div class="seg"><button aria-pressed={i18n.lang === 'tr'} onclick={() => i18n.set('tr')}>Türkçe</button><button aria-pressed={i18n.lang === 'en'} onclick={() => i18n.set('en')}>English</button></div></div>
        </div>
      </div></div>

      <Panel title={t('account.password')}><form {@attach FormValidation.attach} class="stack" onsubmit={changePassword}>
        <div class="field"><FieldLabel for="cp" help={t('help.account.current')}>{t('account.current')}</FieldLabel><input id="cp" class="input" type="password" autocomplete="current-password" bind:value={cur} required /></div>
        <div class="field"><FieldLabel for="np" help={t('help.account.new')}>{t('account.new')}</FieldLabel><input id="np" class="input" type="password" autocomplete="new-password" maxlength="256" bind:value={next} required />{#if PasswordHint.weak(next)}<span class="hint warn-text">{t('common.weakPassword')}</span>{/if}</div>
        <div><button class="btn primary" type="submit" disabled={busy || !cur || !next}>{t('common.save')}</button></div>
      </form></Panel>
    </div>

    <div class="stack">
      <Panel title={t('account.totp')} bodyClass="stack">
        {#snippet aside()}<StatusBadge status={session.admin?.totpEnabled ? 'active' : 'expired'} label={session.admin?.totpEnabled ? t('account.totpOn') : t('account.totpOff')} />{/snippet}
        <p class="small muted">{t('account.totpDesc')}</p>
        {#if session.admin?.totpEnabled}
          <div><button class="btn danger" onclick={() => { disableOpen = true; }}>{t('account.disableTotp')}</button></div>
        {:else if enrol}
          <form {@attach FormValidation.attach} class="stack" onsubmit={confirmTotp}>
            <p class="small">{t('account.scan')}</p>
            <!-- eslint-disable-next-line svelte/no-at-html-tags -- the SVG is drawn locally by qr.js from the enrolment URI -->
            <div class="qr">{@html enrol.svg}</div>
            <div class="row wrap small"><span class="muted">{t('account.secret')}:</span><code class="break-all">{enrol.secret}</code><CopyButton text={enrol.secret} /></div>
            <div class="field"><FieldLabel for="tc" help={t('help.account.totpCode')}>{t('login.code')}</FieldLabel><input id="tc" class="input mono" inputmode="numeric" pattern={'[0-9]{6}'} maxlength="6" autocomplete="one-time-code" bind:value={code} required /></div>
            <div class="row"><button class="btn primary" type="submit" disabled={busy || code.length !== 6}>{t('account.enableTotp')}</button><button class="btn ghost" type="button" onclick={() => { enrol = null; }}>{t('common.cancel')}</button></div>
          </form>
        {:else}
          <div><button class="btn primary" onclick={startTotp} disabled={busy}><Icon name="shield" size={16} /> {t('account.enableTotp')}</button></div>
        {/if}
      </Panel>

      <Panel title={t('account.sessions')} flush>
        {#snippet aside()}{#if items.length > 1}<button class="btn sm danger" onclick={() => { othersOpen = true; }} disabled={busy}>{t('account.logoutOthers')}</button>{/if}{/snippet}
        {#if sessions.error}<ErrorBox error={sessions.error} onretry={() => sessions.load()} />
        {:else}<div class="table-wrap"><table class="table">
        <thead><tr><th>{t('auth.device')}</th><th>{t('common.ip')}</th><th>{t('auth.lastSeen')}</th></tr></thead>
        <tbody>{#each items as s (s.id)}<tr><td class="small truncate cap-xl">{s.userAgent ?? '–'}{#if s.current} <span class="badge ok plain">{t('account.thisDevice')}</span>{/if}</td><td class="mono small">{s.ip ?? '–'}</td><td><Time value={s.lastSeenAt} /></td></tr>{/each}</tbody>
      </table></div>{/if}
      </Panel>
    </div>
  </div>
</Page>

<Confirm {failure} open={confirmDisable} title={t('account.disableTotpTitle')} message={t('account.disableTotpConfirm', { name: session.admin?.username ?? '' })} danger irreversible={false} confirmLabel={t('account.disableTotp')} {busy} onconfirm={disableTotp} oncancel={() => { confirmDisable = false; }} />
<Confirm {failure} open={othersOpen} title={t('account.logoutOthers')} message={t('account.logoutOthersDesc')} danger confirmLabel={t('account.logoutOthers')} {busy} onconfirm={logoutOthers} oncancel={() => { othersOpen = false; }} />
<Dialog {failure} help={t('help.dialog.disableTotp')} open={disableOpen} title={t('account.disableTotp')} onclose={() => { disableOpen = false; }}>
  <p class="small muted lead">{t('account.disableTotpDesc')}</p>
  <form {@attach FormValidation.attach} bind:this={disableForm} class="stack" onsubmit={(e) => { e.preventDefault(); confirmDisable = true; }}>
    <div class="field"><FieldLabel for="dp" help={t('help.account.disablePassword')}>{t('common.password')}</FieldLabel><input id="dp" class="input" type="password" autocomplete="current-password" bind:value={dPassword} required /></div>
    <div class="field"><FieldLabel for="dc" help={t('help.account.disableCode')}>{t('login.code')}</FieldLabel><input id="dc" class="input mono" inputmode="numeric" minlength="6" maxlength="6" pattern={'[0-9]{6}'} bind:value={dCode} required /></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}<button class="btn" onclick={() => { disableOpen = false; }}>{t('common.cancel')}</button><button class="btn danger solid" onclick={() => disableForm?.requestSubmit()} disabled={busy}>{t('account.disableTotp')}</button>{/snippet}
</Dialog>

<style>
  .two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  .two > * { min-width: 0; }
  @media (max-width: 900px) { .two { grid-template-columns: minmax(0, 1fr); } }
  .avatar { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); font-weight: 700; }
  .qr { width: 200px; background: #fff; padding: 8px; border-radius: 8px; }
  .qr :global(svg) { display: block; width: 100%; height: auto; }
  .who { font-weight: 650; }
  .prefs { gap: 16px; }
</style>
