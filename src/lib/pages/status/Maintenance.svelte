<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** Status page operations: maintenance windows (plan, delete) and e-mail subscribers (list, remove). */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import { untrack } from 'svelte';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import MaintenanceForm from './MaintenanceForm.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import { api } from '#lib/client/api.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-status`);
  const STATES = /** @type {const} */ (['', 'current', 'upcoming', 'past']);
  /** @type {''|'current'|'upcoming'|'past'} */ let state = $state(/** @type {any} */ (STATES.includes(/** @type {any} */ (route.url.searchParams.get('state') ?? '')) ? route.url.searchParams.get('state') ?? '' : ''));
  const windows = new Paged(() => `${base}/maintenance?${new URLSearchParams({ limit: '50', ...(state ? { state } : {}) })}`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const subs = new Paged(() => `${base}/subscribers`, (url, cursor) => {
    if (!session.isAdmin) return Promise.resolve({ items: [], nextCursor: null });
    return api.get(cursor ? `${url}?cursor=${encodeURIComponent(cursor)}` : url);
  });
  const load = () => Promise.all([windows.load(), subs.load()]);
  $effect(() => { sid; untrack(() => subs.load()); });
  $effect(() => { const s = state; sid; untrack(() => { Navigation.replaceQuery(route.url, { state: s || null }); windows.reset(); windows.load(); }); });
  const sb = $derived(/** @type {any} */ (subs.data));

  let busy = $state(false);
  // Plan or change a window: the form dialog is shared; `editing` holds the window being changed.
  let formOpen = $state(false);
  /** @type {any|null} */ let editing = $state(null);
  /** @type {any|null} */ let endingNow = $state(null);
  /** @type {any|null} */ let viewing = $state(null);
  /** @param {any|null} w */
  function openForm(w) { editing = w; formOpen = true; }
  /** @param {Record<string, unknown>} body */
  async function submitForm(body) {
    if (editing && !Object.keys(body).length) { toasts.info(t('common.noChanges')); formOpen = false; return; }
    busy = true;
    try {
      if (editing) await api.patch(`${base}/maintenance/${encodeURIComponent(editing.id)}`, body); else await api.post(`${base}/maintenance`, body);
      toasts.ok(t(editing ? 'stx.mntUpdated' : 'stx.mntCreated')); formOpen = false; await windows.load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
  async function endNow() {
    if (!endingNow) return;
    busy = true;
    try { await api.patch(`${base}/maintenance/${encodeURIComponent(endingNow.id)}`, { endsAt: new Date().toISOString() }); toasts.ok(t('stx.mntEnded')); endingNow = null; await windows.load(); }
    catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @type {{ kind: 'window'|'subscriber', id: string, label: string, series: boolean }|null} */ let removing = $state(null);
  async function remove() {
    if (!removing) return;
    busy = true;
    try {
      await api.delete(`${base}/${removing.kind === 'window' ? 'maintenance' : 'subscribers'}/${encodeURIComponent(removing.id)}`);
      toasts.ok(t(removing.kind === 'window' ? 'stx.mntDeleted' : 'stx.subDeleted')); removing = null; viewing = null; await load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.statusMaintenance')} docs={sid} title={t('stx.maintenance')} desc={t('stx.maintenanceDesc')} back="/atc-status/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => openForm(null)} aria-label={t('stx.mntCreate')} title={t('stx.mntCreate')}><Icon name="plus" size={16} /><span class="hide-m"> {t('stx.mntCreate')}</span></button>{/if}
    <RefreshButton onclick={load} />
  {/snippet}
  <Panel title={t('stx.mntWindows')} flush>
    {#snippet aside()}
      <div class="seg">{#each STATES as s (s)}<button aria-pressed={state === s} onclick={() => { state = s; }}>{s ? t(`stx.mntState.${s}`) : t('common.all')}</button>{/each}</div>
    {/snippet}
    {#if windows.error}<ErrorBox error={windows.error} onretry={() => windows.load()} />
    {:else if !windows.loaded}<Skeleton rows={3} />
    {:else if !windows.items.length}<Empty icon="clock" title={t('stx.mntEmpty')} desc={t('stx.mntEmptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('stx.mntTitle')}</th><th>{t('stx.mntState')}</th><th>{t('stx.mntStarts')}</th><th class="hide-m">{t('stx.mntEnds')}</th><th class="hide-m">{t('stx.mntMonitors')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
        <tbody>{#each windows.items as m (m.id)}<tr>
          <td class="small"><span class="truncate wtitle" title={m.message || m.title}>{m.title}</span>{#if m.recurrence}<div class="xs faint">{t(`stx.mntEvery.${m.recurrence.every}`)} · {t('stx.mntOccurrence', { n: m.occurrence })}{#if m.recurrence.count}&nbsp;/ {m.recurrence.count}{/if}</div>{/if}</td>
          <td><StatusBadge status={m.state} label={t(`stx.mnt.${m.state}`)} /></td>
          <td class="small nowrap"><Time value={m.startsAt} mode="absolute" /></td>
          <td class="small nowrap hide-m"><Time value={m.endsAt} mode="absolute" /></td>
          <td class="xs hide-m truncate {m.monitors ? 'mono' : 'muted'} cap-s">{m.monitors ? m.monitors.join(', ') : t('stx.mntAll')}</td>
          {#if session.isAdmin}<td class="right"><RowMenu label={t('common.actions')} items={[
            ...(m.state !== 'ended' ? [{ label: t('common.edit'), icon: 'settings', run: () => openForm(m) }] : []),
            ...(m.state === 'active' ? [{ label: t('stx.mntEndNow'), icon: 'pause', run: () => { endingNow = m; } }] : []),
            { label: t('common.delete'), icon: 'trash', danger: true, run: () => { removing = { kind: 'window', id: m.id, label: m.title, series: Boolean(m.recurrence || m.occurrence > 1) }; } },
          ]} /></td>{/if}
        </tr>{/each}</tbody>
      </table></div>
      <LoadMore list={windows} />
    {/if}
  </Panel>

  {#if session.isAdmin}
    <div class="spacer"></div>
    <Panel title={t('stx.subscribers')} flush>
      {#if subs.error}<ErrorBox error={subs.error} onretry={() => subs.load()} />
      {:else if !sb}<Skeleton rows={3} />
      {:else}
        <div class="grid counts">
          <Stat label={t('stx.subConfirmed')} value={fmt.int(sb.counts?.confirmed ?? 0)} />
          <Stat label={t('stx.subPending')} value={fmt.int((sb.counts?.total ?? 0) - (sb.counts?.confirmed ?? 0))} />
        </div>
        {#if !sb.enabled}<p class="small muted note">{t('stx.subDisabled')}</p>{/if}
        {#if !subs.items.length}<Empty icon="mail" title={t('stx.subEmpty')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('stx.subEmail')}</th><th>{t('stx.mntState')}</th><th class="hide-m">{t('stx.subDigest')}</th><th class="hide-m">{t('common.created')}</th><th></th></tr></thead>
            <tbody>{#each subs.items as s (s.id)}
              <LinkRow onopen={() => { viewing = s; }} primaryClass="mono small">
                {#snippet primary()}<span class="truncate email" title={s.email}>{s.email}</span>{/snippet}
                <td><StatusBadge status={s.confirmed ? 'confirmed' : 'unconfirmed'} label={t(s.confirmed ? 'stx.subConfirmedOne' : 'stx.subPendingOne')} /></td>
                <td class="small hide-m">{t(`stx.digest.${s.digest ?? 'none'}`)}</td>
                <td class="small nowrap hide-m"><Time value={s.createdAt} /></td>
                <td class="right"><button class="btn sm" disabled={busy} onclick={() => { removing = { kind: 'subscriber', id: s.id, label: s.email, series: false }; }}>{t('stx.subRemove')}</button></td>
              </LinkRow>
            {/each}</tbody>
          </table></div>
          <LoadMore list={subs} />
        {/if}
      {/if}
    </Panel>
  {/if}
</Page>

<MaintenanceForm {failure} open={formOpen} initial={editing} {busy} onsubmit={submitForm} onclose={() => { formOpen = false; }} />
<Dialog {failure} help={t('help.dialog.statusSubscriber')} open={viewing !== null} title={t('stx.subDetail')} onclose={() => { viewing = null; }}>
  {#if viewing}
    <dl class="kv">
      <dt>{t('stx.subEmail')}</dt><dd class="mono small">{viewing.email}</dd>
      <dt>{t('stx.mntState')}</dt><dd><StatusBadge status={viewing.confirmed ? 'confirmed' : 'unconfirmed'} label={t(viewing.confirmed ? 'stx.subConfirmedOne' : 'stx.subPendingOne')} /></dd>
      <dt>{t('common.created')}</dt><dd><Time value={viewing.createdAt} mode="absolute" /></dd>
      {#if viewing.confirmedAt}<dt>{t('stx.subConfirmedAt')}</dt><dd><Time value={viewing.confirmedAt} mode="absolute" /></dd>{/if}
      <dt>{t('stx.subFollows')}<HelpTip text={t('help.stx.subFollows')} /></dt><dd class="small">{viewing.monitors?.length ? '' : t('stx.subAllMonitors')}{#if viewing.monitors?.length}<span class="mono">{viewing.monitors.join(', ')}</span>{/if}</dd>
      <dt>{t('stx.subDigest')}<HelpTip text={t('help.stx.subDigest')} /></dt><dd>{t(`stx.digest.${viewing.digest ?? 'none'}`)}</dd>
    </dl>
    <p class="small muted">{t('stx.subReadOnly')}</p>
  {/if}
  {#snippet footer()}<button class="btn" onclick={() => { viewing = null; }}>{t('common.close')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={endingNow !== null} title={t('stx.mntEndNow')} message={endingNow ? t('stx.mntEndNowDesc', { name: endingNow.title }) : ''} confirmLabel={t('stx.mntEndNow')} {busy} onconfirm={endNow} oncancel={() => { endingNow = null; }} />
<Confirm {failure} open={removing !== null} title={removing?.kind === 'window' ? t('stx.mntDelete') : t('stx.subRemove')} message={removing ? t(removing.kind === 'window' ? (removing.series ? 'stx.mntDeleteSeriesDesc' : 'stx.mntDeleteDesc') : 'stx.subRemoveDesc', { name: removing.label }) : ''} danger confirmLabel={removing?.kind === 'window' ? t('common.delete') : t('stx.subRemove')} {busy} onconfirm={remove} oncancel={() => { removing = null; }} />

<style>
  .wtitle { display: block; max-width: 240px; }
  .email { display: block; max-width: 260px; }
  .counts { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); padding: 12px 16px; }
  .note { padding: 0 16px 12px; }
</style>
