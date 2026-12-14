<script>
  /** Status page operations: maintenance windows (plan, delete) and e-mail subscribers (list, remove). */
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
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-status`);
  const STATES = /** @type {const} */ (['', 'current', 'upcoming', 'past']);
  /** @type {''|'current'|'upcoming'|'past'} */ let state = $state(/** @type {any} */ (STATES.includes(/** @type {any} */ (route.url.searchParams.get('state') ?? '')) ? route.url.searchParams.get('state') ?? '' : ''));
  /** @type {any[]} */ let all = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let loaded = $state(false);
  let more = $state(false);
  /** @type {unknown} */ let listError = $state(null);
  /** @param {string|null} c */
  async function loadWindows(c = null) {
    if (c) more = true;
    try {
      const q = new URLSearchParams({ limit: '50', ...(state ? { state } : {}), ...(c ? { cursor: c } : {}) });
      const r = /** @type {any} */ (await api.get(`${base}/maintenance?${q}`));
      all = c ? [...all, ...r.items] : r.items; cursor = r.nextCursor; listError = null; loaded = true;
    } catch (e) { listError = e; } finally { more = false; }
  }
  /** @type {any[]} */ let moreSubs = $state([]);
  /** @type {string|null} */ let subsNext = $state(null);
  let subsBusy = $state(false);
  const subs = new Resource(async () => {
    if (!session.isAdmin) return null;
    const r = /** @type {any} */ (await api.get(`${base}/subscribers`));
    moreSubs = []; subsNext = r.nextCursor;
    return r;
  });
  async function loadMoreSubs() {
    subsBusy = true;
    try { const r = /** @type {any} */ (await api.get(`${base}/subscribers?cursor=${encodeURIComponent(subsNext ?? '')}`)); moreSubs = [...moreSubs, ...r.items]; subsNext = r.nextCursor; } catch (e) { toasts.error(e); } finally { subsBusy = false; }
  }
  const load = () => Promise.all([loadWindows(null), subs.load()]);
  $effect(() => { sid; untrack(() => subs.load()); });
  $effect(() => { const s = state; sid; untrack(() => { Navigation.replaceQuery(route.url, { state: s || null }); loaded = false; loadWindows(null); }); });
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
    busy = true;
    try {
      if (editing) await api.patch(`${base}/maintenance/${encodeURIComponent(editing.id)}`, body); else await api.post(`${base}/maintenance`, body);
      toasts.ok(t(editing ? 'stx.mntUpdated' : 'stx.mntCreated')); formOpen = false; await loadWindows(null);
    } catch (e) { toasts.error(e); } finally { busy = false; }
  }
  async function endNow() {
    if (!endingNow) return;
    busy = true;
    try { await api.patch(`${base}/maintenance/${encodeURIComponent(endingNow.id)}`, { endsAt: new Date().toISOString() }); toasts.ok(t('stx.mntEnded')); endingNow = null; await loadWindows(null); }
    catch (e) { toasts.error(e); } finally { busy = false; }
  }
  /** @type {{ kind: 'window'|'subscriber', id: string, label: string, series: boolean }|null} */ let removing = $state(null);
  async function remove() {
    if (!removing) return;
    busy = true;
    try {
      await api.delete(`${base}/${removing.kind === 'window' ? 'maintenance' : 'subscribers'}/${encodeURIComponent(removing.id)}`);
      toasts.ok(t(removing.kind === 'window' ? 'stx.mntDeleted' : 'stx.subDeleted')); removing = null; viewing = null; await load();
    } catch (e) { toasts.error(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.statusMaintenance')} docs={sid} title={t('stx.maintenance')} desc={t('stx.maintenanceDesc')} back="/atc-status/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => openForm(null)} aria-label={t('stx.mntCreate')} title={t('stx.mntCreate')}><Icon name="plus" size={16} /><span class="hide-m"> {t('stx.mntCreate')}</span></button>{/if}
    <button class="btn icon" onclick={load} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <Panel title={t('stx.mntWindows')} flush>
    {#snippet aside()}
      <div class="seg">{#each STATES as s (s)}<button aria-pressed={state === s} onclick={() => { state = s; }}>{s ? t(`stx.mntState.${s}`) : t('common.all')}</button>{/each}</div>
    {/snippet}
    {#if listError}<ErrorBox error={listError} onretry={() => loadWindows(null)} />
    {:else if !loaded}<Skeleton rows={3} />
    {:else if !all.length}<Empty icon="clock" title={t('stx.mntEmpty')} desc={t('stx.mntEmptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('stx.mntTitle')}</th><th>{t('stx.mntState')}</th><th>{t('stx.mntStarts')}</th><th class="hide-m">{t('stx.mntEnds')}</th><th class="hide-m">{t('stx.mntMonitors')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
        <tbody>{#each all as m (m.id)}<tr>
          <td class="small"><span class="truncate wtitle" title={m.message || m.title}>{m.title}</span>{#if m.recurrence}<div class="xs faint">{t(`stx.mntEvery.${m.recurrence.every}`)} · {t('stx.mntOccurrence', { n: m.occurrence })}{#if m.recurrence.count}&nbsp;/ {m.recurrence.count}{/if}</div>{/if}</td>
          <td><StatusBadge status={m.state} label={t(`stx.mnt.${m.state}`)} /></td>
          <td class="small nowrap"><Time value={m.startsAt} mode="absolute" /></td>
          <td class="small nowrap hide-m"><Time value={m.endsAt} mode="absolute" /></td>
          <td class="xs hide-m truncate {m.monitors ? 'mono' : 'muted'}" style="max-width:200px">{m.monitors ? m.monitors.join(', ') : t('stx.mntAll')}</td>
          {#if session.isAdmin}<td class="right"><RowMenu label={t('common.actions')} items={[
            ...(m.state !== 'ended' ? [{ label: t('common.edit'), icon: 'settings', run: () => openForm(m) }] : []),
            ...(m.state === 'active' ? [{ label: t('stx.mntEndNow'), icon: 'pause', run: () => { endingNow = m; } }] : []),
            { label: t('common.delete'), icon: 'trash', danger: true, run: () => { removing = { kind: 'window', id: m.id, label: m.title, series: Boolean(m.recurrence || m.occurrence > 1) }; } },
          ]} /></td>{/if}
        </tr>{/each}</tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={() => loadWindows(cursor)} />
    {/if}
  </Panel>

  {#if session.isAdmin}
    <div style="height:20px"></div>
    <Panel title={t('stx.subscribers')} flush>
      {#if subs.error}<ErrorBox error={subs.error} onretry={() => subs.load()} />
      {:else if !sb}<Skeleton rows={3} />
      {:else}
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr));padding:12px 16px">
          <Stat label={t('stx.subConfirmed')} value={fmt.int(sb.counts?.confirmed ?? 0)} />
          <Stat label={t('stx.subPending')} value={fmt.int((sb.counts?.total ?? 0) - (sb.counts?.confirmed ?? 0))} />
        </div>
        {#if !sb.enabled}<p class="small muted" style="padding:0 16px 12px">{t('stx.subDisabled')}</p>{/if}
        {#if !sb.items.length}<Empty icon="mail" title={t('stx.subEmpty')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('stx.subEmail')}</th><th>{t('stx.mntState')}</th><th class="hide-m">{t('stx.subDigest')}</th><th class="hide-m">{t('common.created')}</th><th></th></tr></thead>
            <tbody>{#each [...sb.items, ...moreSubs] as s (s.id)}
              <LinkRow onopen={() => { viewing = s; }} primaryClass="mono small">
                {#snippet primary()}<span class="truncate email" title={s.email}>{s.email}</span>{/snippet}
                <td><StatusBadge status={s.confirmed ? 'confirmed' : 'unconfirmed'} label={t(s.confirmed ? 'stx.subConfirmedOne' : 'stx.subPendingOne')} /></td>
                <td class="small hide-m">{t(`stx.digest.${s.digest ?? 'none'}`)}</td>
                <td class="small nowrap hide-m"><Time value={s.createdAt} /></td>
                <td class="right"><button class="btn sm" disabled={busy} onclick={() => { removing = { kind: 'subscriber', id: s.id, label: s.email, series: false }; }}>{t('stx.subRemove')}</button></td>
              </LinkRow>
            {/each}</tbody>
          </table></div>
          <LoadMore cursor={subsNext} busy={subsBusy} onmore={loadMoreSubs} />
        {/if}
      {/if}
    </Panel>
  {/if}
</Page>

<MaintenanceForm open={formOpen} initial={editing} {busy} onsubmit={submitForm} onclose={() => { formOpen = false; }} />
<Dialog help={t('help.dialog.statusSubscriber')} open={viewing !== null} title={t('stx.subDetail')} onclose={() => { viewing = null; }}>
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
<Confirm open={endingNow !== null} title={t('stx.mntEndNow')} message={endingNow ? t('stx.mntEndNowDesc', { name: endingNow.title }) : ''} confirmLabel={t('stx.mntEndNow')} {busy} onconfirm={endNow} oncancel={() => { endingNow = null; }} />
<Confirm open={removing !== null} title={removing?.kind === 'window' ? t('stx.mntDelete') : t('stx.subRemove')} message={removing ? t(removing.kind === 'window' ? (removing.series ? 'stx.mntDeleteSeriesDesc' : 'stx.mntDeleteDesc') : 'stx.subRemoveDesc', { name: removing.label }) : ''} danger confirmLabel={removing?.kind === 'window' ? t('common.delete') : t('stx.subRemove')} {busy} onconfirm={remove} oncancel={() => { removing = null; }} />

<style>
  .right { text-align: right; width: 1%; white-space: nowrap; }
  .wtitle { display: block; max-width: 240px; }
  .email { display: block; max-width: 260px; }
</style>
