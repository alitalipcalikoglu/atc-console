<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** Recurring exports: cron, source and output, next and last run; create, edit, pause or resume, and delete (typed confirmation). */
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import ScheduleForm from './ScheduleForm.svelte';
  import { ExportOptions } from '#lib/client/export-options.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { untrack } from 'svelte';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { services } from '#lib/client/services.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const base = $derived(`/services/${sid}/atc-export`);
  const svc = $derived(services.get(sid));
  let enabledFilter = $state(route.url.searchParams.get('enabled') ?? '');
  const qs = () => { const p = new URLSearchParams({ limit: '50' }); if (enabledFilter) p.set('enabled', enabledFilter); return p.toString(); };
  const list = new Paged(qs, (query, cursor) => api.get(`${base}/schedules?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const sources = new Resource(() => api.get(`${base}/sources`));
  const srcList = $derived(/** @type {any[]} */ (/** @type {any} */ (sources.data)?.items ?? []));
  const labelOf = (/** @type {string} */ id) => srcList.find((s) => s.id === id)?.label ?? id;
  $effect(() => { sources.load(); });
  $effect(() => { const q = { enabled: enabledFilter }; untrack(() => { Navigation.replaceQuery(route.url, q); list.load(); }); });
  /** @type {any} */ let editing = $state(null);
  let formOpen = $state(false);
  /** @type {any} */ let doomed = $state(null);
  /** @type {any} */ let pausing = $state(null);
  async function pause() { if (await toggle(pausing)) pausing = null; }
  let busy = $state(false);
  /** @type {any} */ let formError = $state(null);
  /** @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(fn, ok) {
    busy = true;
    try { await fn(); toasts.ok(ok); return true; } catch (e) { failure.show(e); return false; } finally { busy = false; }
  }
  /** @param {Record<string, unknown>} body */
  async function save(body) {
    formError = null;
    if (editing && !Object.keys(body).length) { toasts.info(t('common.noChanges')); formOpen = false; editing = null; return; }
    busy = true;
    try {
      if (editing) await api.patch(`${base}/schedules/${editing.id}`, body); else await api.post(`${base}/schedules`, body);
      toasts.ok(t(editing ? 'ex.scheduleSaved' : 'ex.scheduleCreated'));
      formOpen = false; editing = null; await list.load();
    } catch (e) {
      // A bad cron or time zone is shown on its own field; anything else is a toast.
      if (['INVALID_CRON', 'INVALID_TIMEZONE'].includes(/** @type {any} */ (e)?.code)) formError = e; else failure.show(e);
    } finally { busy = false; }
  }
  /** @param {any} s */
  const toggle = (s) => run(async () => { await api.patch(`${base}/schedules/${s.id}`, { enabled: !s.enabled }); await list.load(); }, t(s.enabled ? 'ex.schedulePaused' : 'ex.scheduleResumed'));
  async function remove() {
    if (await run(() => api.delete(`${base}/schedules/${doomed.id}`), t('ex.scheduleDeleted'))) { doomed = null; await list.load(); }
  }
  const word = (/** @type {any} */ s) => s?.name || s?.id?.slice(-6);
</script>

<Page help={t('help.page.exportSchedules')} docs={sid} title={t('ex.schedules')} desc={svc?.label} back="/atc-export/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => { editing = null; formError = null; formOpen = true; }} aria-label={t('ex.createSchedule')} title={t('ex.createSchedule')}><Icon name="plus" size={16} /><span class="hide-m"> {t('ex.createSchedule')}</span></button>{/if}
    <RefreshButton onclick={() => list.load()} disabled={list.loading} />
  {/snippet}
  <Panel title={t('ex.schedules')} flush>
    {#snippet aside()}
      <select id="sc-enabled" class="select auto" bind:value={enabledFilter} aria-label={t('common.status')}><option value="">{t('ex.allSchedules')}</option><option value="true">{t('ex.onlyEnabled')}</option><option value="false">{t('ex.onlyPaused')}</option></select><HelpTip text={t('help.ex.scheduleFilter')} for="sc-enabled" />
    {/snippet}
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if list.loading && !list.items.length}<Skeleton rows={4} />
    {:else if !list.items.length}<Empty icon="clock" title={t('ex.noSchedules')} desc={t('ex.noSchedulesDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('ex.schedule')}</th><th>{t('ex.cron')}</th><th>{t('common.status')}</th><th class="hide-m">{t('ex.nextRunAt')}</th><th class="hide-m">{t('ex.lastRun')}</th><th></th></tr></thead>
        <tbody>
          {#each list.items as s (s.id)}
            <LinkRow onopen={() => { editing = s; formError = null; formOpen = true; }}>
              {#snippet primary()}{s.name || labelOf(s.source)}<div class="xs faint">{labelOf(s.source)} · {ExportOptions.summary(s)}</div>{/snippet}
              <td class="mono small nowrap">{s.cron}<div class="xs faint">{s.timezone} · {t(`ex.catchUp.${s.catchUp}`)}</div></td>
              <td><StatusBadge status={s.enabled ? 'active' : 'paused'} /></td>
              <td class="hide-m small">{#if s.nextRunAt}<Time value={s.nextRunAt} />{:else}–{/if}</td>
              <td class="hide-m small">{#if s.lastRunAt}<Time value={s.lastRunAt} />{#if s.lastJobId}<div class="xs"><a href="/atc-export/{sid}/exports/{s.lastJobId}">{t('ex.lastJob')}</a></div>{/if}{:else}–{/if}{#if s.lastError}<div class="xs danger-text" title={s.lastError}>{s.lastError}</div>{/if}<div class="xs faint">{t('ex.runs', { n: s.runs })} · <a href="/atc-export/{sid}?schedule={s.id}">{t('ex.viewJobs')}</a></div></td>
              <td class="align-end">{#if session.isAdmin}<RowMenu label={t('common.actions')} items={[
                { label: s.enabled ? t('ex.pause') : t('ex.resume'), icon: s.enabled ? 'pause' : 'play', run: () => { if (s.enabled) pausing = s; else toggle(s); } },
                { label: t('ex.deleteSchedule'), icon: 'trash', danger: true, run: () => { doomed = s; } },
              ]} />{/if}</td>
            </LinkRow>
          {/each}
        </tbody>
      </table></div>
      <LoadMore {list} />
    {/if}
  </Panel>
</Page>

<ScheduleForm {failure} open={formOpen} sources={srcList} initial={editing} {busy} error={formError} onsubmit={save} onclose={() => { formOpen = false; editing = null; formError = null; }} />
<Confirm {failure} open={pausing !== null} title={t('ex.pause')} message={t('ex.pauseDesc', { name: pausing?.name ?? '' })} danger irreversible={false} confirmLabel={t('ex.pause')} {busy} onconfirm={pause} oncancel={() => { pausing = null; }} />
<Confirm {failure} open={doomed !== null} title={t('ex.deleteSchedule')} message={t('ex.deleteScheduleDesc')} danger typeWord={word(doomed)} confirmLabel={t('common.delete')} {busy} onconfirm={remove} oncancel={() => { doomed = null; }} />

<style>
  .select.auto { width: auto; }
  .nowrap { white-space: nowrap; }
</style>
