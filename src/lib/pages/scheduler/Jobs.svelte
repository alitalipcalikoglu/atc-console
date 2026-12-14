<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import JobForm from './JobForm.svelte';
  import RunCancel from './RunCancel.svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { goto } from '$app/navigation';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const STATUSES = ['pending', 'running', 'retrying', 'succeeded', 'failed', 'skipped', 'cancelled'];
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), stats.load(), runs.load(), pause.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  let enabled = $state(route.url.searchParams.get('enabled') ?? '');
  let q = $state(route.url.searchParams.get('q') ?? '');
  let tag = $state(route.url.searchParams.get('tag') ?? '');
  let runStatus = $state(route.url.searchParams.get('status') ?? '');
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const qs = (/** @type {string|null} */ c) => { const p = new URLSearchParams({ limit: '50' }); if (enabled) p.set('enabled', enabled); if (q.trim()) p.set('q', q.trim()); if (tag.trim()) p.set('tag', tag.trim().toLowerCase()); if (c) p.set('cursor', c); return p.toString(); };
  const stats = new Resource(() => api.get(`/services/${sid}/atc-scheduler/stats`));
  /** Service-wide pause: since/by/until for the banner; `stats.paused` alone says whether it is set. */
  const pause = new Resource(() => api.get(`/services/${sid}/atc-scheduler/pause`));
  const ps = $derived(/** @type {{ paused: boolean, since: string|null, by: string|null, until: string|null }|undefined} */ (pause.data));
  const list = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-scheduler/jobs?${qs(null)}`));
    items = r.items; cursor = r.nextCursor; return r;
  });
  /** @type {any[]} */ let runItems = $state([]);
  /** @type {string|null} */ let runBefore = $state(null);
  let runMore = $state(false);
  const rqs = (/** @type {string|null} */ b) => { const p = new URLSearchParams({ limit: '20' }); if (runStatus) p.set('status', runStatus); if (b) p.set('cursor', b); return p.toString(); };
  const runs = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-scheduler/runs?${rqs(null)}`));
    runItems = r.items; runBefore = r.nextCursor; return r;
  });
  const timer = new FilterTimer();
  $effect(() => { enabled; q; tag; timer.schedule(() => { Navigation.replaceQuery(route.url, { enabled, q, tag }); list.load(); }); return () => timer.cancel(); });
  $effect(() => { runStatus; Navigation.replaceQuery(route.url, { status: runStatus }); runs.load(); });
  $effect(() => { stats.load(); pause.load(); });
  // Pause all: a dialog takes the optional end time, a confirmation applies it; resume all goes straight to a confirmation.
  let pauseOpen = $state(false);
  let pauseUntil = $state('');
  /** @type {'pause'|'resume'|null} */ let pauseConfirm = $state(null);
  let pauseBusy = $state(false);
  const pauseUntilError = $derived(pauseUntil !== '' && (Number.isNaN(Date.parse(pauseUntil)) || Date.parse(pauseUntil) <= Date.now()) ? t('sl.invalidDate') : '');
  async function applyPause() {
    pauseBusy = true;
    try {
      if (pauseConfirm === 'pause') { await api.post(`/services/${sid}/atc-scheduler/pause`, pauseUntil ? { until: new Date(pauseUntil).toISOString() } : {}); toasts.ok(t('sc.pausedAll')); pauseOpen = false; }
      else { await api.delete(`/services/${sid}/atc-scheduler/pause`); toasts.ok(t('sc.resumedAll')); }
      pauseConfirm = null;
      await Promise.all([pause.load(), stats.load()]);
    } catch (e) { toasts.error(e); } finally { pauseBusy = false; }
  }
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-scheduler/jobs?${qs(cursor)}`)); items = [...items, ...r.items]; cursor = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { more = false; }
  }
  async function loadMoreRuns() {
    runMore = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-scheduler/runs?${rqs(runBefore)}`)); runItems = [...runItems, ...r.items]; runBefore = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { runMore = false; }
  }
  const st = $derived(/** @type {any} */ (stats.data));
  /** @type {Record<string, boolean>} */ let busy = $state({});
  /** @param {any} j @param {boolean} next */
  async function toggle(j, next) {
    busy = { ...busy, [j.name]: true };
    try {
      const r = /** @type {any} */ (await api.patch(`/services/${sid}/atc-scheduler/jobs/${encodeURIComponent(j.name)}`, { enabled: next }));
      items = items.map((x) => (x.name === j.name ? r.job : x));
      toasts.ok(t(next ? 'sc.resumed' : 'sc.pausedOk'));
      stats.load();
    } catch (e) { toasts.error(e); } finally { busy = { ...busy, [j.name]: false }; }
  }
  let createOpen = $state(false);
  let creating = $state(false);
  /** @type {string[]} */ let targetKeys = $state([]);
  /** @type {string[]} */ let timezones = $state([]);
  /** Target keys and timezones are fetched once, before the dialog opens, so its defaults can use them. */
  async function openCreate() {
    if (!timezones.length) {
      try {
        const [k, z] = await Promise.all([api.get(`/services/${sid}/atc-scheduler/target-keys`), api.get(`/services/${sid}/atc-scheduler/timezones`)]);
        targetKeys = /** @type {any} */ (k).items; timezones = /** @type {any} */ (z).items;
      } catch (e) { toasts.error(e); return; }
    }
    createOpen = true;
  }
  /** @param {any} body */
  async function create(body) {
    creating = true;
    try { const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-scheduler/jobs`, body)); toasts.ok(t('sc.created', { name: r.job.name })); createOpen = false; goto(`/atc-scheduler/${sid}/jobs/${r.job.name}`); }
    catch (e) { toasts.error(e); } finally { creating = false; }
  }
  const svc = $derived(services.get(sid));
</script>

<Page help={t('help.page.scheduler')} docs={sid} title={svc?.label ?? t('sc.title')} desc={t('sc.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    {#if session.isAdmin && ps}
      {#if ps.paused}<button class="btn" onclick={() => { pauseConfirm = 'resume'; }} disabled={pauseBusy} aria-label={t('sc.resumeAll')} title={t('sc.resumeAll')}><Icon name="play" size={16} /><span class="hide-m"> {t('sc.resumeAll')}</span></button>
      {:else}<button class="btn" onclick={() => { pauseUntil = ''; pauseOpen = true; }} disabled={pauseBusy} aria-label={t('sc.pauseAll')} title={t('sc.pauseAll')}><Icon name="pause" size={16} /><span class="hide-m"> {t('sc.pauseAll')}</span></button>{/if}
    {/if}
    {#if session.isAdmin}<button class="btn primary" onclick={openCreate} aria-label={t('sc.create')} title={t('sc.create')}><Icon name="plus" size={16} /><span class="hide-m"> {t('sc.create')}</span></button>{/if}
    <button class="btn icon" onclick={refreshNow} disabled={service.inFlight} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <ServiceTabs type="atc-scheduler" {sid} />
  <PollStats {sid} />
  {#if ps?.paused}
    <div style="margin-bottom:16px"><Notice tone="warn" icon="pause">
      {t('sc.pausedBanner', { by: ps.by ?? '–', since: ps.since ? fmt.dateTime(ps.since) : '–' })} {ps.until ? t('sc.pausedUntil', { until: fmt.dateTime(ps.until) }) : t('sc.pausedByHand')}
      {#snippet actions()}{#if session.isAdmin}<button class="btn sm" onclick={() => { pauseConfirm = 'resume'; }} disabled={pauseBusy}><Icon name="play" size={14} /> {t('sc.resumeAll')}</button>{/if}{/snippet}
    </Notice></div>
  {/if}
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin-bottom:20px">
    <Stat label={t('sc.jobs')} value={fmt.int(st?.jobs?.total)} sub={st ? `${fmt.int(st.jobs.enabled)} ${t('sc.enabled').toLowerCase()} · ${fmt.int(st.jobs.total - st.jobs.enabled)} ${t('sc.pausedJobs')}${st.jobs.autoDisabled ? ` · ${fmt.int(st.jobs.autoDisabled)} ${t('sc.autoDisabledJobs')}` : ''}` : undefined} subTone={st?.jobs?.autoDisabled ? 'warn' : ''} />
    <Stat label={t('sc.nextDue')} value={st ? (st.jobs.nextDueAt ? fmt.relative(st.jobs.nextDueAt) : '–') : '–'} sub={st?.jobs?.nextDueAt ? fmt.dateTime(st.jobs.nextDueAt) : st ? t('sc.nothingDue') : undefined} />
    <Stat label={t('sc.failed24h')} value={fmt.int(st?.runs?.last24h?.failed)} sub={st ? `${fmt.int(st.runs.last24h.succeeded)} ${t('sc.succeededShort')}` : undefined} tone={st?.runs?.last24h?.failed ? 'danger' : ''} />
    <Stat label={t('sc.inFlight')} value={st ? (st.worker.running ? fmt.int(st.worker.inFlight) : '–') : '–'} sub={st ? (st.worker.running ? `${fmt.int(st.worker.concurrency)} ${t('sc.concurrency')}` : t('sc.workerStopped')) : undefined} tone={st && !st.worker.running ? 'danger' : ''} />
  </div>

  <div class="stack">
    <Panel title={t('sc.jobs')} flush>
      {#snippet aside()}
        <div class="seg"><button aria-pressed={enabled === ''} onclick={() => { enabled = ''; }}>{t('common.all')}</button><button aria-pressed={enabled === 'true'} onclick={() => { enabled = 'true'; }}>{t('sc.enabled')}</button><button aria-pressed={enabled === 'false'} onclick={() => { enabled = 'false'; }}>{t('sc.paused')}</button></div>
        <input id="sc-search" class="input" style="width:min(220px,100%)" type="search" placeholder={t('sc.search')} bind:value={q} data-help-group="sc-filters" aria-label={t('sc.search')} />
        <span class="row tight" style="flex:1 1 120px;max-width:160px"><input id="sc-tag" class="input" type="search" placeholder={t('sl.tag')} bind:value={tag} data-help-group="sc-filters" aria-label={t('sl.tag')} /><HelpTip text={t('help.sc.filters')} for="sc-filters" /></span>
      {/snippet}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if (list.loading || !list.loaded) && !items.length}<Skeleton rows={6} />
      {:else if !items.length}<Empty icon="clock" title={t('sc.emptyTitle')} desc={t('sc.emptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('sc.name')}</th><th>{t('sc.schedule')}</th><th>{t('sc.nextRun')}</th><th>{t('sc.lastRun')}</th><th class="hide-m">{t('sl.tags')}</th><th>{t('sc.enabled')}</th></tr></thead>
          <tbody>
            {#each items as j (j.name)}
              <LinkRow href={`/atc-scheduler/${sid}/jobs/${j.name}`}>
                {#snippet primary()}<code>{j.name}</code>{#if j.description}<div class="xs faint truncate" style="max-width:280px">{j.description}</div>{/if}{/snippet}
                <td style="white-space:nowrap">{#if j.schedule.cron}<span class="mono small">{j.schedule.cron}</span><div class="xs faint">{j.schedule.timezone}</div>{:else}<span class="badge plain">{t('sc.oneShot')}</span><div class="xs faint">{fmt.dateTime(j.schedule.at)}</div>{/if}</td>
                <td style="white-space:nowrap">{#if j.nextRunAt}<Time value={j.nextRunAt} />{:else}<span class="faint">–</span>{/if}</td>
                <td style="white-space:nowrap">{#if j.lastStatus}<StatusBadge status={j.lastStatus} label={t(`sc.status.${j.lastStatus}`)} /> <span class="xs faint"><Time value={j.lastRunAt} /></span>{:else}<span class="faint">{t('sc.never')}</span>{/if}</td>
                <td class="hide-m"><span class="row wrap" style="gap:4px">{#each j.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}</span></td>
                <td><span class="row" style="gap:6px" role="presentation" onclick={(ev) => ev.stopPropagation()}><Switch size="sm" checked={j.enabled} disabled={!session.isAdmin} busy={busy[j.name]} label="{j.name} {t('sc.enabled')}" onchange={(next) => toggle(j, next)} />{#if j.disabledReason === 'failures'}<StatusBadge status="failed" label={t('sc.autoDisabled')} />{/if}</span></td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore {cursor} busy={more} onmore={loadMore} />
      {/if}
    </Panel>

    <Panel title={t('sc.recentRuns')} flush>
      {#snippet aside()}
        <select id="sc-run-status" class="select" style="width:auto" bind:value={runStatus} aria-label={t('common.status')}><option value="">{t('common.status')}: {t('common.all')}</option>{#each STATUSES as s (s)}<option value={s}>{t(`sc.status.${s}`)}</option>{/each}</select><HelpTip text={t('help.sc.runStatus')} for="sc-run-status" />
      {/snippet}
      {#if runs.error}<ErrorBox error={runs.error} onretry={() => runs.load()} />
      {:else if (runs.loading || !runs.loaded) && !runItems.length}<Skeleton rows={4} />
      {:else if !runItems.length}<Empty icon="history" title={t('sc.noRuns')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>#</th><th>{t('sc.job')}</th><th>{t('common.status')}</th><th>{t('sc.scheduledFor')}</th><th class="hide-m">{t('sc.trigger')}</th><th class="hide-m">{t('sc.duration')}</th><th class="hide-m">HTTP</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
          <tbody>
            {#each runItems as r (r.id)}
              <LinkRow href={`/atc-scheduler/${sid}/runs/${r.id}`} primaryClass="mono small">
                {#snippet primary()}{r.id}{/snippet}
                <td><code>{r.job}</code></td>
                <td><StatusBadge status={r.status} label={t(`sc.status.${r.status}`)} />{#if r.attempt > 1 || r.status === 'retrying'} <span class="xs faint">{r.attempt}/{r.maxAttempts}</span>{/if}</td>
                <td style="white-space:nowrap"><Time value={r.scheduledFor} /></td>
                <td class="hide-m small">{t(`sc.trigger.${r.trigger}`)}</td>
                <td class="hide-m small">{fmt.ms(r.durationMs)}</td>
                <td class="hide-m mono small">{r.httpStatus ?? '–'}</td>
                {#if session.isAdmin}<td class="right"><RunCancel {sid} run={r} ondone={() => runs.load()} /></td>{/if}
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore cursor={runBefore} busy={runMore} onmore={loadMoreRuns} />
      {/if}
    </Panel>
  </div>
</Page>

<JobForm open={createOpen} {sid} busy={creating} {targetKeys} {timezones} onsubmit={create} onclose={() => { createOpen = false; }} />
<Dialog help={t('help.dialog.scPause')} open={pauseOpen} title={t('sc.pauseAll')} onclose={() => { pauseOpen = false; }}>
  <div class="stack">
    <p class="small muted" style="margin:0">{t('sc.pauseAllDesc')}</p>
    <div class="field"><FieldLabel for="sc-pause-until" help={t('help.sc.pauseUntil')}>{t('sc.pauseUntil')}</FieldLabel><input id="sc-pause-until" class="input" type="datetime-local" bind:value={pauseUntil} aria-invalid={pauseUntilError ? 'true' : undefined} />{#if pauseUntilError}<span class="error">{pauseUntilError}</span>{:else}<span class="hint">{t('sc.pauseUntilHint')}</span>{/if}</div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => { pauseOpen = false; }} disabled={pauseBusy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => { pauseConfirm = 'pause'; }} disabled={pauseBusy || Boolean(pauseUntilError)}><Icon name="pause" size={14} /> {t('sc.pauseAll')}</button>
  {/snippet}
</Dialog>
<Confirm open={pauseConfirm !== null} title={pauseConfirm === 'resume' ? t('sc.resumeAll') : t('sc.pauseAll')} message={pauseConfirm === 'resume' ? t('sc.resumeAllDesc') : t('sc.pauseAllDesc')} danger={pauseConfirm === 'pause'} irreversible={false} confirmLabel={pauseConfirm === 'resume' ? t('sc.resumeAll') : t('sc.pauseAll')} busy={pauseBusy} onconfirm={applyPause} oncancel={() => { pauseConfirm = null; }} />
