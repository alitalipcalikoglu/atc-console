<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import AuditLink from '#lib/components/AuditLink.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const res = new Resource(() => api.get(`/services/${sid}/atc-auth/users/${id}`));
  $effect(() => { res.load(); });
  const d = $derived(/** @type {any} */ (res.data));
  const u = $derived(d?.user);
  /** @type {null|'disable'|'delete'|'revokeAll'|'anonymize'|'resetMfa'|'unlock'|'forceChange'|'forgetAll'} */
  let confirm = $state(null);
  /** Remembered device id awaiting its forget confirmation. @type {string|null} */
  let forgetting = $state(null);
  /** Passkey awaiting its removal confirmation. @type {any} */
  let removingKey = $state(null);
  let emailOpen = $state(false);
  let newEmail = $state('');
  const emailOk = $derived(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim()));
  function downloadExport() {
    const a = document.createElement('a');
    a.href = `/api${base}/export`; a.download = `user-${id}.json`;
    document.body.append(a); a.click(); a.remove();
  }
  /** Session id awaiting revoke confirmation. @type {string|null} */
  let revoking = $state(null);
  let busy = $state(false);
  /** @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(fn, ok, reload = true) {
    busy = true;
    try { await fn(); toasts.ok(ok); confirm = null; revoking = null; forgetting = null; removingKey = null; if (reload) await res.load(); return true; } catch (e) { failure.show(e); return false; } finally { busy = false; }
  }
  const base = $derived(`/services/${sid}/atc-auth/users/${id}`);
</script>

<Page help={t('help.page.authUser')} docs={sid} title={u?.email ?? t('auth.user')} back="/atc-auth/{sid}">
  {#snippet actions()}
    <AuditLink targetId={id} />
    {#if u && session.isAdmin}
      {#if u.lockedUntil}<button class="btn" onclick={() => { confirm = 'unlock'; }} disabled={busy}><Icon name="unlock" size={16} /> {t('auth.unlock')}</button>{/if}
      {#if u.status === 'active'}<button class="btn danger" onclick={() => { confirm = 'disable'; }} disabled={busy}><Icon name="lock" size={16} /> {t('auth.disable')}</button>
      {:else}<button class="btn" onclick={() => run(() => api.patch(base, { status: 'active' }), t('auth.updated'))} disabled={busy}><Icon name="unlock" size={16} /> {t('auth.enable')}</button>{/if}
      <button class="btn danger" onclick={() => { confirm = 'delete'; }} disabled={busy}><Icon name="trash" size={16} /> {t('common.delete')}</button>
      <RowMenu label={t('common.actions')} items={[
        ...(u.emailVerified ? [] : [{ label: t('auth.resend'), icon: 'mail', run: () => run(() => api.post(`${base}/resend-verification`, { email: u.email }), t('auth.sent'), false) }]),
        { label: t('auth.resetEmail'), icon: 'key', run: () => { confirm = 'resetEmail'; } },
        { label: t('auth.changeEmail'), icon: 'mail', run: () => { newEmail = ''; emailOpen = true; } },
        { label: t('auth.export'), icon: 'download', run: downloadExport },
        ...(u.mustChangePassword ? [] : [{ label: t('auth.forceChange'), icon: 'key', danger: true, run: () => { confirm = 'forceChange'; } }]),
        ...(u.mfaEnabled ? [{ label: t('auth.resetMfa'), icon: 'shield', danger: true, run: () => { confirm = 'resetMfa'; } }] : []),
        { label: t('auth.anonymize'), icon: 'shield', danger: true, run: () => { confirm = 'anonymize'; } },
      ]} />
    {/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}

  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !u}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row wrap toolbar apart">
          <StatusBadge status={u.lockedUntil ? 'locked' : u.status} label={u.lockedUntil ? t('auth.locked') : undefined} />
          {#if u.emailVerified}<span class="badge ok">{t('auth.verified')}</span>{:else}<span class="badge warn">{t('auth.unverified')}</span>{/if}
          {#if u.mfaEnabled}<span class="badge ok">{t('auth.mfaOn')}</span>{/if}
          {#if u.passkeys}<span class="badge info">{t('auth.passkeysN', { n: u.passkeys })}</span>{/if}
          {#if u.mustChangePassword}<span class="badge warn">{t('auth.mustChange')}</span>{/if}
          <span class="mono xs muted">{u.id}</span><CopyButton text={u.id} />
        </div>
        <dl class="kv">
          <dt>{t('common.name')}</dt><dd>{u.name ?? '–'}</dd>
          <dt>{t('common.created')}</dt><dd><Time value={u.createdAt} mode="absolute" /></dd>
          <dt>{t('auth.passwordChanged')}</dt><dd><Time value={u.passwordChangedAt} /></dd>
          {#if u.emailVerifiedAt}<dt>{t('auth.verified')}</dt><dd><Time value={u.emailVerifiedAt} mode="absolute" /></dd>{/if}
          {#if u.mfaEnabledAt}<dt>{t('auth.mfa')}</dt><dd><Time value={u.mfaEnabledAt} mode="absolute" /></dd>{/if}
          {#if u.lockedUntil}<dt>{t('auth.locked')}</dt><dd class="danger-text"><Time value={u.lockedUntil} /></dd>{/if}
        </dl>
      </div></div>

      <Panel flush>
        {#snippet head()}<h2 class="grow">{t('auth.sessions')} <span class="badge plain">{d.sessions.length}</span></h2>
          {#if d.sessions.length && session.isAdmin}<button class="btn sm danger" onclick={() => { confirm = 'revokeAll'; }}>{t('auth.revokeAll')}</button>{/if}{/snippet}
          {#if !d.sessions.length}<p class="small muted none-note">{t('auth.noSessions')}</p>
          {:else}<div class="table-wrap"><table class="table">
            <thead><tr><th>{t('auth.device')}</th><th class="hide-m">{t('common.ip')}</th><th>{t('auth.lastSeen')}</th><th class="hide-m">{t('auth.expires')}</th><th></th></tr></thead>
            <tbody>{#each d.sessions as s (s.id)}<tr>
              <td class="truncate small cap-3xl" title={s.userAgent ?? ''}>{s.userAgent ?? '–'}</td><td class="mono small hide-m">{s.ip ?? '–'}</td>
              <td><Time value={s.lastUsedAt} /></td><td class="hide-m"><Time value={s.expiresAt} /></td>
              <td>{#if session.isAdmin}<button class="btn sm danger" onclick={() => { revoking = s.id; }} disabled={busy}>{t('auth.revoke')}</button>{/if}</td>
            </tr>{/each}</tbody></table></div>{/if}
      </Panel>

      {#if d.devices}
        <Panel flush>
          {#snippet head()}<h2 class="grow">{t('auth.devices')} <span class="badge plain">{d.devices.length}</span></h2>
            {#if d.devices.length && session.isAdmin}<button class="btn sm danger" onclick={() => { confirm = 'forgetAll'; }}>{t('auth.forgetAll')}</button>{/if}{/snippet}
          {#if !d.devices.length}<p class="small muted none-note">{t('auth.noDevices')}</p>
          {:else}<div class="table-wrap"><table class="table">
            <thead><tr><th>{t('auth.device')}</th><th class="hide-m">{t('common.ip')}</th><th>{t('auth.lastSeen')}</th><th class="hide-m">{t('auth.expires')}</th><th></th></tr></thead>
            <tbody>{#each d.devices as x (x.id)}<tr>
              <td class="truncate small cap-3xl" title={x.userAgent ?? ''}>{x.userAgent ?? '–'}</td><td class="mono small hide-m">{x.ip ?? '–'}</td>
              <td><Time value={x.lastUsedAt} /></td><td class="hide-m"><Time value={x.expiresAt} /></td>
              <td>{#if session.isAdmin}<button class="btn sm danger" onclick={() => { forgetting = x.id; }} disabled={busy}>{t('auth.forget')}</button>{/if}</td>
            </tr>{/each}</tbody></table></div>{/if}
        </Panel>
      {/if}

      {#if d.passkeys}
        <Panel flush>
          {#snippet head()}<h2 class="grow">{t('auth.passkeys')} <span class="badge plain">{d.passkeys.length}</span></h2>{/snippet}
          {#if !d.passkeys.length}<p class="small muted none-note">{t('auth.noPasskeys')}</p>
          {:else}<div class="table-wrap"><table class="table">
            <thead><tr><th>{t('common.name')}</th><th class="hide-m">{t('auth.pkKind')}</th><th>{t('auth.lastSeen')}</th><th class="hide-m">{t('common.created')}</th><th></th></tr></thead>
            <tbody>{#each d.passkeys as k (k.id)}<tr>
              <td class="small">{k.name ?? '–'}<div class="xs faint mono">{k.id}</div></td>
              <td class="small hide-m">{k.alg}{#if k.backedUp}&nbsp;· {t('auth.pkSynced')}{/if}{#if k.transports?.length}&nbsp;· {k.transports.join(', ')}{/if}</td>
              <td><Time value={k.lastUsedAt} /></td><td class="hide-m"><Time value={k.createdAt} /></td>
              <td>{#if session.isAdmin}<button class="btn sm danger" onclick={() => { removingKey = k; }} disabled={busy}>{t('common.delete')}</button>{/if}</td>
            </tr>{/each}</tbody></table></div>{/if}
        </Panel>
      {/if}

      <Panel title={t('auth.events')} flush>
          {#if !d.events.length}<Empty icon="list" title={t('audit.emptyTitle')} />
          {:else}<div class="table-wrap"><table class="table">
            <thead><tr><th>{t('common.at')}</th><th>{t('audit.action')}</th><th class="hide-m">{t('common.ip')}</th><th class="hide-m">{t('common.details')}</th></tr></thead>
            <tbody>{#each d.events as e (e.seq)}<tr>
              <td class="nowrap"><Time value={e.at} /></td>
              <td><code class="{/failed|locked|reuse/.test(e.type) ? 'danger-text' : ''}">{e.type}</code></td>
              <td class="mono small hide-m">{e.ip ?? '–'}</td>
              <td class="small muted mono hide-m">{e.meta ? JSON.stringify(e.meta) : ''}</td>
            </tr>{/each}</tbody></table></div>{/if}
      </Panel>
    </div>
  {/if}
</Page>

<Confirm {failure} open={revoking !== null} title={t('auth.revoke')} message={t('auth.revokeDesc')} danger confirmLabel={t('auth.revoke')} {busy} onconfirm={() => run(() => api.delete(`${base}/sessions/${revoking}`), t('auth.revoked'))} oncancel={() => { revoking = null; }} />
<Confirm {failure} open={confirm === 'disable'} title={t('auth.disable')} message={t('auth.disableDesc')} danger irreversible={false} confirmLabel={t('auth.disable')} {busy} onconfirm={() => run(() => api.patch(base, { status: 'disabled' }), t('auth.updated'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'revokeAll'} title={t('auth.revokeAll')} message={t('auth.revokeAllDesc')} danger confirmLabel={t('auth.revokeAll')} {busy} onconfirm={() => run(async () => { const r = /** @type {any} */ (await api.delete(`${base}/sessions`)); toasts.info(t('auth.revokedAll', { n: r.revoked })); }, t('auth.updated'))} oncancel={() => { confirm = null; }} />
<Dialog {failure} help={t('help.dialog.authEmail')} open={emailOpen} title={t('auth.changeEmail')} onclose={() => { emailOpen = false; }}>
  <p class="small muted lead">{t('auth.changeEmailDesc')}</p>
  <div class="field"><FieldLabel for="ne" help={t('help.auth.newEmail')}>{t('auth.newEmail')}</FieldLabel><input id="ne" class="input" type="email" autocomplete="off" bind:value={newEmail} aria-invalid={newEmail && !emailOk ? 'true' : undefined} /></div>
  {#snippet footer()}<button class="btn" onclick={() => { emailOpen = false; }}>{t('common.cancel')}</button><button class="btn primary" disabled={busy || !emailOk} onclick={async () => { if (await run(() => api.patch(base, { email: newEmail.trim() }), t('auth.emailChanged'))) emailOpen = false; }}>{t('common.save')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={confirm === 'resetEmail'} title={t('auth.resetEmail')} message={t('auth.resetEmailDesc', { email: u?.email ?? '' })} irreversible={false} confirmLabel={t('auth.resetEmail')} {busy} onconfirm={() => run(() => api.post(`${base}/password-reset-email`, { email: u.email }), t('auth.sent'), false)} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'unlock'} title={t('auth.unlock')} message={t('auth.unlockDesc')} irreversible={false} confirmLabel={t('auth.unlock')} {busy} onconfirm={() => run(() => api.post(`${base}/unlock`, {}), t('auth.unlocked'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'forceChange'} title={t('auth.forceChange')} message={t('auth.forceChangeDesc')} danger irreversible={false} confirmLabel={t('auth.forceChange')} {busy} onconfirm={() => run(() => api.patch(base, { mustChangePassword: true }), t('auth.forceChanged'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={forgetting !== null} title={t('auth.forget')} message={t('auth.forgetDesc')} danger confirmLabel={t('auth.forget')} {busy} onconfirm={() => run(() => api.delete(`${base}/devices/${forgetting}`), t('auth.forgotten'))} oncancel={() => { forgetting = null; }} />
<Confirm {failure} open={confirm === 'forgetAll'} title={t('auth.forgetAll')} message={t('auth.forgetAllDesc')} danger confirmLabel={t('auth.forgetAll')} {busy} onconfirm={() => run(async () => { const r = /** @type {any} */ (await api.delete(`${base}/devices`)); toasts.info(t('auth.forgottenAll', { n: r.forgotten })); }, t('auth.updated'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={removingKey !== null} title={t('auth.removePasskey')} message={t('auth.removePasskeyDesc', { name: removingKey?.name ?? removingKey?.id ?? '' })} danger confirmLabel={t('common.delete')} {busy} onconfirm={() => run(() => api.delete(`${base}/passkeys/${removingKey.id}`), t('auth.passkeyRemoved'))} oncancel={() => { removingKey = null; }} />
<Confirm {failure} open={confirm === 'resetMfa'} title={t('auth.resetMfa')} message={t('auth.resetMfaDesc')} danger irreversible={false} confirmLabel={t('auth.resetMfa')} {busy} onconfirm={() => run(() => api.delete(`${base}/mfa`), t('auth.mfaWasReset'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'anonymize'} title={t('auth.anonymizeTitle')} message={t('auth.anonymizeDesc')} danger typeWord={u?.email ?? ''} confirmLabel={t('auth.anonymize')} {busy} onconfirm={() => run(() => api.post(`${base}/anonymize`, {}), t('auth.anonymized'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('auth.deleteUser')} message={t('auth.deleteDesc')} danger typeWord={u?.email ?? ''} confirmLabel={t('common.delete')} {busy} onconfirm={() => run(async () => { await api.delete(base); Navigation.follow(`/atc-auth/${sid}`); }, t('auth.userDeleted'), false)} oncancel={() => { confirm = null; }} />
