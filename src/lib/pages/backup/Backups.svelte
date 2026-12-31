<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** Backup service home: totals, sources with their newest backup and "back up now", and the backup history. */
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Time from '#lib/components/Time.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import WalSegments from './WalSegments.svelte';
  import ReconcileResult from './ReconcileResult.svelte';
  import RekeyResult from './RekeyResult.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import { untrack } from 'svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const service = $derived(poller.for(sid));
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-backup`);
  const stats = new Resource(() => api.get(`${base}/stats`));
  const sources = new Resource(() => api.get(`${base}/sources`));
  const st = $derived(/** @type {any} */ (stats.data));
  const srcItems = $derived(/** @type {any[]} */ (/** @type {any} */ (sources.data)?.items ?? []));
  const STATUSES = /** @type {const} */ (['', 'ok', 'failed']);
  /** @type {''|'ok'|'failed'} */ let status = $state(/** @type {any} */ (STATUSES.includes(/** @type {any} */ (route.url.searchParams.get('status') ?? '')) ? route.url.searchParams.get('status') ?? '' : ''));
  /** `''` lists everything. @type {''|'true'|'false'} */ let safety = $state('');
  /** @type {''|'true'|'false'} */ let authenticated = $state('');
  const list = new Paged(() => new URLSearchParams({ limit: '50', ...(status ? { status } : {}), ...(safety ? { safety } : {}), ...(authenticated ? { authenticated } : {}) }).toString(), (query, cursor) => api.get(`${base}/backups?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const reloadAll = () => Promise.all([stats.load(), sources.load(), list.load()]);
  $effect(() => service.subscribe(() => reloadAll()));
  $effect(() => { stats.load(); sources.load(); });
  $effect(() => { const s = status; void safety; void authenticated; untrack(() => { Navigation.replaceQuery(route.url, { status: s || null }); list.load(); }); });
  const refreshNow = () => service.trigger();
  const svc = $derived(services.get(sid));
  // ---- operator actions on the whole service: both are unscoped-key routes of the backup service
  /** @type {'reconcile'|'rekey'|null} */ let confirm = $state(null);
  let opBusy = $state(false);
  let importOpen = $state(false);
  /** @type {any|null} */ let reconciled = $state(null);
  /** @type {any|null} */ let rekeyed = $state(null);
  async function reconcile() {
    opBusy = true;
    try { reconciled = await api.post(`${base}/reconcile`, {}); confirm = null; await reloadAll(); }
    catch (e) { failure.show(e); } finally { opBusy = false; }
  }
  async function rekey() {
    opBusy = true;
    try { rekeyed = await api.post(`${base}/rekey`, {}); confirm = null; await reloadAll(); }
    catch (e) { failure.show(e); } finally { opBusy = false; }
  }
  /** @type {string|null} */ let running = $state(null);
  /** @param {string} id */
  async function backupNow(id) {
    running = id;
    try {
      const r = /** @type {any} */ (await api.post(`${base}/sources/${encodeURIComponent(id)}/backups`, {}));
      if (r.backup.status === 'ok') toasts.ok(t('bk.done', { source: id, size: fmt.bytes(r.backup.size) }));
      else toasts.error(new Error(t('bk.failedRun', { source: id, error: r.backup.error ?? '' })));
      await reloadAll();
    } catch (e) { failure.show(e); } finally { running = null; }
  }
</script>

<Page help={t('help.page.backup')} docs={sid} title={svc?.label ?? t('bk.title')} desc={t('bk.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    {#if session.isAdmin}<RowMenu label={t('common.actions')} items={[
      { label: t('bk.reconcile'), icon: 'check', disabled: !st?.media, run: () => { confirm = 'reconcile'; } },
      { label: t('bk.import'), icon: 'download', run: () => { importOpen = true; } },
      { label: t('bk.rekey'), icon: 'shield', danger: true, run: () => { confirm = 'rekey'; } },
    ]} />{/if}
    <RefreshButton onclick={refreshNow} disabled={service.inFlight} />
  {/snippet}
  <ServiceTabs type="atc-backup" {sid} />
  <PollStats {sid} />
  <div class="grid stat-row">
    <Stat label={t('bk.sources')} value={st ? fmt.int(st.sources) : undefined} sub={st ? (st.intervalMin ? t('bk.every', { n: st.intervalMin }) : t('bk.manualOnly')) : undefined} />
    <Stat label={t('bk.kept')} value={st ? fmt.int(st.backups) : undefined} sub={st ? t('bk.retention', { n: st.retentionCount, days: st.retentionDays }) : undefined} />
    <Stat label={t('bk.stored')} value={st ? fmt.bytes(st.bytes) : undefined} sub={st ? (st.media ? t('bk.mediaOn') : t('bk.mediaOff')) : undefined} />
    <Stat label={t('bk.failing')} value={st ? fmt.int(st.failing.length) : undefined} tone={st?.failing.length ? 'danger' : ''} />
    <Stat label={t('bk.stale')} value={st ? fmt.int(st.stale.length) : undefined} tone={st?.stale.length ? 'warn' : ''} />
  </div>

  <div class="stack">
    {#if st?.mediaCopyRefused?.length}<Notice tone="warn">{t('bk.copyRefused', { sources: st.mediaCopyRefused.join(', ') })}</Notice>{/if}
    <Panel title={t('bk.sources')} flush>
      {#if sources.error}<ErrorBox error={sources.error} onretry={() => sources.load()} />
      {:else if sources.loading && !srcItems.length}<Skeleton rows={4} />
      {:else if !srcItems.length}<Empty icon="database" title={t('bk.noSources')} desc={t('bk.noSourcesDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('bk.source')}</th><th>{t('bk.last')}</th><th class="hide-m">{t('bk.size')}</th><th class="hide-m">{t('bk.kept')}</th><th class="hide-m">{t('bk.nextDue')}</th><th class="hide-m">{t('bk.mediaCopy')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
          <tbody>
            {#each srcItems as s (s.id)}
              <tr>
                <td><code>{s.id}</code><div class="xs faint mono">{s.kind === 'tree' ? `${t('bk.kindTree')} · ` : ''}{s.file}{#if !s.exists}{` · ${t('bk.missing')}`}{/if}</div></td>
                <td>{#if s.running}<StatusBadge status="running" label={t('bk.s.running')} />{:else if s.lastBackup}<span class="row wrap tight"><StatusBadge status={s.lastBackup.status} label={t(`bk.s.${s.lastBackup.status}`)} /><span class="small"><Time value={s.lastBackup.startedAt} /></span>{#if s.lastDrill && !s.lastDrill.ok}<StatusBadge status="failed" label={t('bk.drill')} />{/if}</span>{:else}<span class="faint">–</span>{/if}</td>
                <td class="hide-m small">{fmt.bytes(s.size)}</td>
                <td class="hide-m small">{fmt.int(s.backups)} · {fmt.bytes(s.bytes)}</td>
                <td class="hide-m small">{#if s.nextDueAt}<Time value={s.nextDueAt} />{:else}–{/if}</td>
                <td class="hide-m">{#if s.mediaCopy}<StatusBadge status={s.mediaCopy} />{:else}<span class="faint">–</span>{/if}</td>
                {#if session.isAdmin}<td class="right"><button class="btn sm" onclick={() => backupNow(s.id)} disabled={running !== null || s.running || !s.exists} aria-label={t('bk.runNow')} title={t('bk.runNow')}><Icon name="play" size={14} /><span class="hide-m"> {running === s.id ? t('bk.runningNow') : t('bk.runNow')}</span></button></td>{/if}
              </tr>
            {/each}
          </tbody>
        </table></div>
      {/if}
    </Panel>

    <Panel title={t('bk.history')} flush>
      {#snippet aside()}
        <div class="seg">{#each STATUSES as s (s)}<button aria-pressed={status === s} onclick={() => { status = s; }}>{s ? t(`bk.s.${s}`) : t('bk.all')}</button>{/each}</div>
      {/snippet}
      <div class="row wrap list-filters">
        <div class="row"><select id="bk-safety" class="select" aria-label={t('bk.safety')} bind:value={safety}><option value="">{t('bk.safetyAll')}</option><option value="true">{t('bk.safetyOnly')}</option><option value="false">{t('bk.safetyNone')}</option></select><HelpTip text={t('help.backup.safety')} for="bk-safety" /></div>
        <div class="row"><select id="bk-auth" class="select" aria-label={t('bk.authentication')} bind:value={authenticated}><option value="">{t('bk.authAll')}</option><option value="true">{t('bk.authOnly')}</option><option value="false">{t('bk.authNone')}</option></select><HelpTip text={t('help.backup.authentication')} for="bk-auth" /></div>
      </div>
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if list.loading && !list.items.length}<Skeleton rows={4} />
      {:else if !list.items.length}<Empty icon="database" title={t('bk.noBackups')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('bk.source')}</th><th>{t('bk.status')}</th><th class="hide-m">{t('bk.trigger')}</th><th class="hide-m">{t('bk.size')}</th><th class="hide-m">{t('bk.keyId')}</th><th class="hide-m">{t('bk.mediaCopy')}</th><th>{t('bk.started')}</th></tr></thead>
          <tbody>
            {#each list.items as b (b.id)}
              <LinkRow href={`/atc-backup/${sid}/backups/${b.id}`}>
                {#snippet primary()}<code>{b.source}</code><div class="xs faint mono">{b.id}</div>{/snippet}
                <td><span class="row wrap tight"><StatusBadge status={b.status} label={t(`bk.s.${b.status}`)} />{#if b.authenticated === false}<StatusBadge status="unauthenticated" />{/if}</span>{#if b.status === 'failed'}<div class="xs faint truncate err">{b.error}</div>{/if}</td>
                <td class="hide-m small">{t(`bk.t.${b.trigger}`)}</td>
                <td class="hide-m small">{fmt.bytes(b.size)}{#if b.encrypted}&nbsp;· {t('bk.encrypted')}{/if}</td>
                <td class="hide-m small">{#if b.keyId}<code>{b.keyId}</code>{:else}<span class="faint">–</span>{/if}</td>
                <td class="hide-m">{#if b.copy}<StatusBadge status={b.copy.status} />{:else}<span class="faint">–</span>{/if}</td>
                <td class="small nowrap"><Time value={b.startedAt} /></td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore {list} />
      {/if}
    </Panel>

    <WalSegments {sid} sources={srcItems} />
  </div>
</Page>

<Confirm {failure} open={confirm === 'reconcile'} title={t('bk.reconcile')} message={t('bk.reconcileDesc')} confirmLabel={t('bk.reconcile')} busy={opBusy} onconfirm={reconcile} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'rekey'} title={t('bk.rekey')} message={t('bk.rekeyDesc')} danger confirmLabel={t('bk.rekey')} busy={opBusy} onconfirm={rekey} oncancel={() => { confirm = null; }} />
<ReconcileResult {sid} result={reconciled} onclose={() => { reconciled = null; }} onreconciled={(r) => { reconciled = r; reloadAll(); }} />
<ImportDialog {sid} open={importOpen} onclose={() => { importOpen = false; }} onimported={reloadAll} />
<RekeyResult result={rekeyed} onclose={() => { rekeyed = null; }} />

<style>
  .stat-row { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); margin-bottom: 20px; }
  .err { display: block; max-width: 240px; }
  .list-filters { gap: 12px; padding: 12px 16px; }
</style>
