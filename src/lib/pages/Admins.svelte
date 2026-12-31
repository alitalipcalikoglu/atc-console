<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { PasswordHint } from '#lib/client/password-hint.js';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import ServiceScope from '#lib/components/ServiceScope.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const failure = new DialogError();
  const list = new Resource(() => api.get('/admins'));
  $effect(() => { list.load(); });
  const items = $derived(/** @type {any} */ (list.data)?.items ?? []);
  let busy = $state(false);
  /** @type {null|'create'|'password'|'services'} */ let dialog = $state(null);
  /** @type {any|null} */ let target = $state(null);
  /** Pending consequential action, confirmed in a modal. @type {{ kind: 'delete'|'disable'|'role'|'password'|'services', admin: any }|null} */ let pending = $state(null);
  let fUsername = $state(''); let fName = $state(''); let fPassword = $state(''); /** @type {'admin'|'viewer'} */ let fRole = $state('viewer'); /** @type {string[]} */ let fServices = $state([]);
  /** @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(fn, ok) { busy = true; try { await fn(); toasts.ok(ok); await list.load(); dialog = null; pending = null; } catch (e) { failure.show(e); } finally { busy = false; } }
  /** @param {(a: any) => Promise<unknown>} fn @param {string} ok */
  const confirmed = async (fn, ok) => {
    const p = pending;
    // A confirmation that lies over a form closes either way, so a refusal is read next to the fields.
    if (p) { await run(() => fn(p.admin), ok); if (dialog) pending = null; }
  };
  function openCreate() { fUsername = fName = fPassword = ''; fRole = 'viewer'; fServices = []; dialog = 'create'; }
</script>

<Page help={t('help.page.admins')} title={t('admins.title')} desc={t('admins.desc')}>
  {#snippet actions()}<button class="btn primary" onclick={openCreate}><Icon name="plus" size={16} /> {t('admins.create')}</button>{/snippet}
  <Panel title={t('admins.title')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.loaded}<Skeleton rows={4} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('common.username')}</th><th class="hide-m">{t('common.name')}</th><th>{t('common.role')}</th><th>{t('common.status')}</th><th class="hide-m">{t('admins.services')}</th><th class="hide-m">{t('admins.totp')}</th><th class="hide-m">{t('admins.lastLogin')}</th><th></th></tr></thead>
        <tbody>{#each items as a (a.id)}
          {const me = $derived(a.id === session.admin?.id)}
          <tr>
            <td class="mono small">{a.username}{#if me} <span class="badge plain">{t('admins.you')}</span>{/if}</td><td class="hide-m">{a.name}</td>
            <td><StatusBadge status={a.role} label={t(`admins.${a.role}`)} /></td>
            <td><StatusBadge status={a.lockedUntil ? 'locked' : a.status} label={a.lockedUntil ? t('auth.locked') : undefined} /></td>
            <td class="hide-m small">{#if a.services}<span class="truncate agent" title={a.services.join(', ')}>{a.services.join(', ')}</span>{:else}{t('admins.accessAll')}{/if}</td>
            <td class="hide-m">{#if a.totpEnabled}<span class="badge ok">{t('account.totpOn')}</span>{:else}<span class="badge">{t('account.totpOff')}</span>{/if}</td>
            <td class="hide-m"><Time value={a.lastLoginAt} /></td>
            <td class="align-end">
              {#if !me}
                <RowMenu label={t('common.actions')} items={[
                  { label: a.role === 'admin' ? `${t('common.role')}: ${t('admins.viewer')}` : `${t('common.role')}: ${t('admins.admin')}`, icon: 'shield', run: () => { pending = { kind: 'role', admin: a }; } },
                  { label: t('admins.editServices'), icon: 'settings', run: () => { target = a; fServices = a.services ?? []; dialog = 'services'; } },
                  { label: a.status === 'active' ? t('admins.disable') : t('admins.enable'), icon: a.status === 'active' ? 'lock' : 'unlock', run: () => { if (a.status === 'active') pending = { kind: 'disable', admin: a }; else run(() => api.patch(`/admins/${a.id}`, { status: 'active' }), t('admins.updated')); } },
                  ...(a.lockedUntil ? [{ label: t('admins.unlock'), icon: 'unlock', run: () => run(() => api.post(`/admins/${a.id}/unlock`), t('admins.unlocked')) }] : []),
                  { label: t('admins.resetPassword'), icon: 'key', run: () => { target = a; fPassword = ''; dialog = 'password'; } },
                  { label: t('admins.delete'), icon: 'trash', danger: true, run: () => { pending = { kind: 'delete', admin: a }; } },
                ]} />
              {/if}
            </td>
          </tr>
        {/each}</tbody>
      </table></div>
    {/if}
  </Panel>
</Page>

<Dialog {failure} help={t('help.dialog.adminCreate')} open={dialog === 'create'} title={t('admins.create')} onclose={() => { dialog = null; }}>
  <div class="stack">
    <div class="field"><FieldLabel for="ae" help={t('help.admins.username')}>{t('common.username')}</FieldLabel><input id="ae" class="input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" bind:value={fUsername} required /></div>
    <div class="field"><FieldLabel for="an" help={t('help.admins.name')}>{t('common.name')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="an" class="input" bind:value={fName} /></div>
    <div class="field"><FieldLabel for="ap" help={t('help.admins.password')}>{t('common.password')}</FieldLabel><input id="ap" class="input" type="password" autocomplete="new-password" maxlength="256" bind:value={fPassword} />{#if PasswordHint.weak(fPassword)}<span class="hint warn-text">{t('common.weakPassword')}</span>{/if}</div>
    <div class="field"><span class="small group-label">{t('common.role')}<HelpTip text={t('help.admins.role')} for="role" /></span>
      <div class="row wrap">
        <label class="checkbox"><input type="radio" name="role" value="viewer" bind:group={fRole} data-help-group="role" /> <span><strong>{t('admins.viewer')}</strong> <span class="muted small">— {t('admins.viewerDesc')}</span></span></label>
        <label class="checkbox"><input type="radio" name="role" value="admin" bind:group={fRole} data-help-group="role" /> <span><strong>{t('admins.admin')}</strong> <span class="muted small">— {t('admins.adminDesc')}</span></span></label>
      </div></div>
    <ServiceScope bind:value={fServices} idPrefix="cs" />
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { dialog = null; }}>{t('common.cancel')}</button><button class="btn primary" disabled={busy || !fUsername || !fPassword} onclick={() => run(() => api.post('/admins', { services: fServices.length ? fServices : null, username: fUsername.trim(), name: fName.trim(), password: fPassword, role: fRole }), t('admins.created'))}>{t('admins.create')}</button>{/snippet}
</Dialog>
<Dialog {failure} help={t('help.dialog.adminServices')} open={dialog === 'services'} title="{t('admins.editServices')} · {target?.username ?? ''}" onclose={() => { dialog = null; }}>
  <ServiceScope bind:value={fServices} idPrefix="es" />
  <p class="small muted follows near">{t('admins.scopedNote')}</p>
  {#snippet footer()}<button class="btn" onclick={() => { dialog = null; }}>{t('common.cancel')}</button><button class="btn primary" disabled={busy} onclick={() => { pending = { kind: 'services', admin: target }; }}>{t('common.save')}</button>{/snippet}
</Dialog>
<Dialog {failure} help={t('help.dialog.adminPassword')} open={dialog === 'password'} title="{t('admins.resetPassword')} · {target?.username ?? ''}" onclose={() => { dialog = null; }}>
  <p class="small muted lead">{t('admins.resetDesc')}</p>
  <div class="field"><FieldLabel for="rp" help={t('help.admins.newPassword')}>{t('account.new')}</FieldLabel><input id="rp" class="input" type="password" autocomplete="new-password" maxlength="256" bind:value={fPassword} />{#if PasswordHint.weak(fPassword)}<span class="hint warn-text">{t('common.weakPassword')}</span>{/if}</div>
  {#snippet footer()}<button class="btn" onclick={() => { dialog = null; }}>{t('common.cancel')}</button><button class="btn primary" disabled={busy || !fPassword} onclick={() => { pending = { kind: 'password', admin: target }; }}>{t('common.save')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={pending?.kind === 'services'} title={t('admins.editServices')} message={fServices.length ? t('admins.servicesConfirm', { name: pending?.admin.username ?? '', services: fServices.join(', ') }) : t('admins.servicesAllConfirm', { name: pending?.admin.username ?? '' })} irreversible={false} confirmLabel={t('common.save')} {busy} onconfirm={() => confirmed((a) => api.patch(`/admins/${a.id}`, { services: fServices.length ? fServices : null }), t('admins.servicesSaved'))} oncancel={() => { pending = null; }} />
<Confirm {failure} open={pending?.kind === 'password'} title={t('admins.resetPassword')} message="{pending?.admin.username ?? ''}: {t('admins.resetDesc')}" danger irreversible={false} confirmLabel={t('admins.resetPassword')} {busy} onconfirm={() => confirmed((a) => api.post(`/admins/${a.id}/password`, { password: fPassword }), t('admins.passwordSet'))} oncancel={() => { pending = null; }} />
<Confirm {failure} open={pending?.kind === 'delete'} title={t('admins.delete')} message="{pending?.admin.username ?? ''}: {t('admins.deleteDesc')}" danger typeWord={pending?.admin.username ?? ''} confirmLabel={t('common.delete')} {busy} onconfirm={() => confirmed((a) => api.delete(`/admins/${a.id}`), t('admins.deleted'))} oncancel={() => { pending = null; }} />
<Confirm {failure} open={pending?.kind === 'disable'} title={t('admins.disable')} message="{pending?.admin.username ?? ''}: {t('admins.disableDesc')}" danger irreversible={false} confirmLabel={t('admins.disable')} {busy} onconfirm={() => confirmed((a) => api.patch(`/admins/${a.id}`, { status: 'disabled' }), t('admins.updated'))} oncancel={() => { pending = null; }} />
<Confirm {failure} open={pending?.kind === 'role'} title={t('common.role')} message="{pending?.admin.username ?? ''}: {pending?.admin.role === 'admin' ? t('admins.toViewerDesc') : t('admins.toAdminDesc')}" confirmLabel={t('common.confirm')} {busy} onconfirm={() => confirmed((a) => api.patch(`/admins/${a.id}`, { role: a.role === 'admin' ? 'viewer' : 'admin' }), t('admins.updated'))} oncancel={() => { pending = null; }} />

<style>
  .agent { max-width: 180px; display: block; }
</style>
