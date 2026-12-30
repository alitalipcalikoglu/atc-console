<script>
  import { FormValidation } from '#lib/client/validation.js';
  import Icon from '#lib/components/Icon.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { goto } from '$app/navigation';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  let username = $state('');
  let password = $state('');
  let code = $state('');
  let busy = $state(false);
  /** @type {string|null} */
  let error = $state(null);
  $effect(() => { document.title = `${t('login.title')} · Console`; document.getElementById(session.totpPending ? 'code' : 'username')?.focus(); });

  /**
   * The message shown under the form: every known code has its own translation; a failed fetch (no
   * status) is a connection problem; anything else is the generic error. The API's English text is
   * never shown as is.
   * @param {unknown} err
   */
  function describe(err) {
    const x = /** @type {{ code?: string, status?: number, details?: { retryAfterSec?: number } }} */ (err ?? {});
    if (x.code === 'ACCOUNT_LOCKED') return t('login.locked', { s: x.details?.retryAfterSec ?? 900 });
    if (x.code && i18n.has(`login.err.${x.code}`)) return t(`login.err.${x.code}`);
    if (x.status === undefined) return t('login.err.NETWORK');
    return t('common.error');
  }
  /** @param {SubmitEvent} e */
  async function submit(e) {
    e.preventDefault();
    busy = true; error = null;
    try {
      const r = await session.login(username.trim(), password);
      if (!r.totpRequired) goto('/', { replace: true, refreshAll: true });
    } catch (err) {
      error = describe(err);
    } finally { busy = false; }
  }
  /** @param {SubmitEvent} e */
  async function submitTotp(e) {
    e.preventDefault();
    busy = true; error = null;
    try { await session.completeTotp(code.trim()); goto('/', { replace: true, refreshAll: true }); }
    catch (err) { error = describe(err); code = ''; }
    finally { busy = false; }
  }
  /** "Use another account" at the second step. A failure is shown under the form, where it now is. */
  async function leave() {
    busy = true; error = null; username = ''; password = ''; code = '';
    try { await session.abandonSignIn(); }
    catch (err) { error = describe(err); }
    finally { busy = false; }
  }
</script>

<svelte:head><title>{t('login.title')} · Console</title></svelte:head>

<div class="login-wrap">
  <form {@attach FormValidation.attach} class="card login" onsubmit={session.totpPending ? submitTotp : submit}>
    <div class="row login-brand"><img class="logo" src="/icons/icon.svg" alt="" width="36" height="36" /><div><h1 class="product">{session.totpPending ? t('login.totpTitle') : t('login.title')}<HelpTip text={session.totpPending ? t('help.login.totp') : t('help.login.page')} /></h1><p class="small muted">{session.totpPending ? t('login.totpSubtitle') : t('login.subtitle')}</p></div></div>
    {#if session.totpPending}
      <div class="field"><FieldLabel for="code" help={t('help.login.code')}>{t('login.code')}</FieldLabel><input id="code" class="input mono otp" inputmode="numeric" pattern={'[0-9]{6}'} maxlength="6" autocomplete="one-time-code" bind:value={code} required /></div>
    {:else}
      <div class="field"><FieldLabel for="username" help={t('help.login.username')}>{t('common.username')}</FieldLabel><input id="username" class="input" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" bind:value={username} required /></div>
      <div class="field"><FieldLabel for="password" help={t('help.login.password')}>{t('common.password')}</FieldLabel><input id="password" class="input" type="password" autocomplete="current-password" bind:value={password} required /></div>
    {/if}
    {#if error}<p class="small danger-text" role="alert">{error}</p>{/if}
    <button class="btn primary submit" type="submit" disabled={busy}>{busy ? t('common.loading') : session.totpPending ? t('login.totpSubmit') : t('login.submit')}</button>
    {#if session.totpPending}<button type="button" class="btn ghost sm" onclick={leave} disabled={busy}>{t('login.backToLogin')}</button>{/if}
    <div class="row xs faint languages">
      <button type="button" class="btn ghost sm" onclick={() => i18n.set(i18n.lang === 'tr' ? 'en' : 'tr')}><Icon name="globe" size={12} /> {i18n.lang === 'tr' ? 'English' : 'Türkçe'}</button>
    </div>
  </form>
</div>

<style>
  .login-wrap { min-height: 100dvh; display: grid; place-items: center; padding: 16px; }
  .login { width: min(400px, 100%); padding: 26px; display: flex; flex-direction: column; gap: 14px; }
  .login-brand { margin-bottom: 18px; }
  .logo { border-radius: 10px; }
  .product { font-size: 1.2rem; }
  .otp { letter-spacing: .3em; font-size: 1.3rem; text-align: center; }
  .submit { min-height: 42px; }
  .languages { justify-content: center; margin-top: 8px; }
</style>
