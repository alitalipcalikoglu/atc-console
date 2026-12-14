<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import RankedList from '#lib/components/RankedList.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { AuditExport } from '#lib/client/audit-export.js';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), stats.load(), summary.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  const HOURS = 24;
  const OUTCOMES = ['', 'success', 'failure', 'denied'];
  /** Filter names as the audit service understands them; every one is also a URL query parameter. */
  const KEYS = /** @type {const} */ (['actionPrefix', 'outcome', 'source', 'actorType', 'actorId', 'targetType', 'targetId', 'requestId', 'ip', 'from', 'to', 'receivedFrom', 'receivedTo', 'order']);
  /** @type {Record<string, string>} */
  let f = $state(Object.fromEntries(KEYS.map((k) => [k, route.url.searchParams.get(k) ?? ''])));
  let showFilters = $state(KEYS.some((k) => k !== 'actionPrefix' && k !== 'outcome' && f[k]));
  /** Filters that narrow the result; the sort order does not. */
  const active = $derived(KEYS.filter((k) => f[k] && k !== 'order').length);
  const TIMES = ['from', 'to', 'receivedFrom', 'receivedTo'];
  /** Query string for the service call; datetime-local values become ISO. @param {string} [cursor] */
  function qs(cursor) {
    const p = new URLSearchParams();
    for (const k of KEYS) {
      const v = f[k].trim();
      if (!v) continue;
      p.set(k, TIMES.includes(k) ? new Date(v).toISOString() : v);
    }
    p.set('limit', '50');
    if (cursor) p.set('cursor', cursor);
    return p.toString();
  }
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const summary = new Resource(() => api.get(`/services/${sid}/status`));
  const stats = new Resource(() => api.get(`/services/${sid}/atc-audit/stats?hours=${HOURS}`));
  const list = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-audit/events?${qs()}`));
    items = r.items; cursor = r.nextCursor; return r;
  });
  const timer = new FilterTimer();
  // Any filter change: mirror into the URL and reload after a short pause (typing); the first load runs at once.
  $effect(() => {
    JSON.stringify(f);
    timer.schedule(() => { Navigation.replaceQuery(route.url, Object.fromEntries(KEYS.map((k) => [k, f[k] || null]))); list.load(); });
    return () => timer.cancel();
  });
  $effect(() => { stats.load(); summary.load(); });
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-audit/events?${qs(cursor ?? undefined)}`)); items = [...items, ...r.items]; cursor = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { more = false; }
  }
  function clearFilters() { f = Object.fromEntries(KEYS.map((k) => [k, ''])); }

  // Chain verification: read-only, but slow on big logs, so it runs only on request.
  let verifying = $state(false);
  /** @type {any} */ let verdict = $state(null);
  async function verify() {
    verifying = true;
    try {
      verdict = await api.get(`/services/${sid}/atc-audit/chain/verify`);
      if (verdict.ok) toasts.ok(t('ev.verifyOk', { n: fmt.int(verdict.checked) })); else toasts.error(new Error(t('ev.verifyBroken', { seq: verdict.firstBroken, reason: verdict.reason ?? '' })));
    } catch (e) { toasts.error(e); } finally { verifying = false; }
  }

  // Export: the dialog fetches one page through the console and saves it; the service's continuation cursor comes back
  // in the X-Next-Cursor header, so a long log is exported page by page ("resume from cursor").
  let exportOpen = $state(false);
  let format = $state(/** @type {'ndjson'|'csv'} */ ('ndjson'));
  let exportRows = $state(AuditExport.DEFAULT_ROWS);
  let resume = $state('');
  let exporting = $state(false);
  /** @type {{ rows: number, nextCursor: string, asked: number, name: string }|null} */ let exported = $state(null);
  /** The events page's own filters, without paging. */
  const exportFilters = $derived.by(() => { const p = new URLSearchParams(qs()); p.delete('limit'); p.delete('cursor'); p.delete('order'); if (f.order) p.set('order', f.order); return p; });
  async function runExport() {
    exporting = true; exported = null;
    try {
      const rows = Math.max(1, Math.floor(Number(exportRows) || AuditExport.DEFAULT_ROWS));
      const page = await AuditExport.fetchPage(AuditExport.url(sid, exportFilters, { format, rows, cursor: resume.trim() || undefined }), format);
      AuditExport.save(page.blob, page.name);
      exported = { rows: page.rows, nextCursor: page.nextCursor, asked: rows, name: page.name };
    } catch (e) { toasts.error(e); } finally { exporting = false; }
  }

  const svc = $derived(services.get(sid));
  const m = $derived(summary.data?.summary);
  const st = $derived(/** @type {any} */ (stats.data));
  /** @param {any} p */
  const party = (p) => (p ? `${p.type}:${p.id}` : '');
</script>

<Page help={t('help.page.audit')} docs={sid} title={svc?.label ?? t('ev.title')} desc={t('ev.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    <a class="btn" href="/atc-audit/{sid}/retention" aria-label={t('ev.retention')} title={t('ev.retention')}><Icon name="lock" size={16} /><span class="hide-m"> {t('ev.retention')}</span></a>
    <button class="btn" onclick={verify} disabled={verifying} aria-label={t('ev.verify')} title={t('ev.verify')}><Icon name="shield" size={16} /><span class="hide-m"> {verifying ? t('ev.verifying') : t('ev.verify')}</span></button>
    <button class="btn" onclick={() => { exportOpen = true; }} aria-label={t('ev.export')} title={t('ev.export')}><Icon name="download" size={16} /><span class="hide-m"> {t('ev.export')}</span></button>
    <button class="btn icon" onclick={refreshNow} disabled={service.inFlight} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <ServiceTabs type="atc-audit" {sid} />
  <PollStats {sid} />

  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:20px">
    <Stat label={t('ev.totalEvents')} value={fmt.int(m?.total)} sub={m?.lastHour != null ? `${t('ev.lastHour')}: ${fmt.int(m.lastHour)}` : undefined} />
    <Stat label={t('ev.window', { h: HOURS })} value={fmt.int(st?.total)} />
    <Stat label={t('ev.failures')} value={fmt.int(st?.byOutcome?.failure ?? (st ? 0 : null))} tone={st?.byOutcome?.failure ? 'danger' : ''} sub={t('ev.window', { h: HOURS })} />
    <Stat label={t('ev.deniedCount')} value={fmt.int(st?.byOutcome?.denied ?? (st ? 0 : null))} tone={st?.byOutcome?.denied ? 'warn' : ''} sub={t('ev.window', { h: HOURS })} />
    <Stat label={t('ev.headSeq')} value={fmt.int(m?.headSeq)} sub={verdict ? (verdict.ok ? t('ev.chainOk') : t('ev.chainBroken')) : undefined} tone={verdict ? (verdict.ok ? 'ok' : 'danger') : ''} />
    <Stat label={t('ev.dbSize')} value={fmt.bytes(m?.dbBytes)} sub={m?.oldestAgeSec != null ? `${t('ev.oldest')}: ${fmt.duration(m.oldestAgeSec)}` : undefined} />
  </div>

  {#if st && st.total > 0}
    <div class="card" style="margin-bottom:20px"><div class="card-body">
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:20px">
        <div>
          <h3 class="subhead">{t('ev.topActions')}</h3>
          <RankedList items={st.topActions.map((/** @type {any} */ a) => ({ id: a.action, label: a.action, mono: true, value: fmt.int(a.count), onclick: () => { f = { ...f, actionPrefix: a.action }; } }))} />
        </div>
        <div>
          <h3 class="subhead">{t('ev.topFailures')}</h3>
          <RankedList items={st.topFailures.map((/** @type {any} */ a) => ({ id: a.action, label: a.action, mono: true, tone: 'danger', value: fmt.int(a.count), onclick: () => { f = { ...f, actionPrefix: a.action, outcome: '' }; } }))} />
        </div>
        <div>
          <h3 class="subhead">{t('ev.bySource')}</h3>
          <RankedList items={st.bySource.map((/** @type {any} */ s) => ({ id: s.source, label: s.source, value: fmt.int(s.count), active: f.source === s.source, onclick: () => { f = { ...f, source: f.source === s.source ? '' : s.source }; } }))} />
          {#if st.topActors.length}
            <h3 class="subhead" style="margin-top:14px">{t('ev.topActors')}</h3>
            <RankedList items={st.topActors.slice(0, 5).map((/** @type {any} */ a) => ({ id: `${a.type}:${a.id}`, label: `${a.type}:${a.id}`, sub: a.name ?? undefined, mono: true, value: fmt.int(a.count), onclick: () => { f = { ...f, actorType: a.type, actorId: a.id }; } }))} />
          {/if}
        </div>
      </div>
    </div></div>
  {/if}

  <Panel title={t('ev.events')} flush>
    {#snippet aside()}
      <div class="seg">{#each OUTCOMES as o (o)}<button aria-pressed={f.outcome === o} onclick={() => { f = { ...f, outcome: o }; }}>{o ? t(`ev.${o}`) : t('common.all')}</button>{/each}</div>
      <input id="f-action" class="input" style="width:min(260px,100%)" type="search" placeholder={t('ev.actionPrefix')} bind:value={f.actionPrefix} /><HelpTip text={t('help.audit.action')} for="f-action" />
      <button class="btn {showFilters ? 'primary' : ''}" onclick={() => { showFilters = !showFilters; }} aria-expanded={showFilters}><Icon name="filter" size={14} /> {t('ev.filters')}{#if active}<span class="count">{active}</span>{/if}</button>
    {/snippet}
    {#if showFilters}
      <div class="filters">
        <div class="field"><FieldLabel for="f-source" help={t('help.audit.source')}>{t('ev.source')}</FieldLabel><input id="f-source" class="input" bind:value={f.source} placeholder="atc-auth" /></div>
        <div class="field"><FieldLabel for="f-actorType" help={t('help.audit.actorType')}>{t('ev.actor')} · {t('ev.type')}</FieldLabel><input id="f-actorType" class="input" bind:value={f.actorType} placeholder="user" /></div>
        <div class="field"><FieldLabel for="f-actorId" help={t('help.audit.actorId')}>{t('ev.actor')} · {t('common.id')}</FieldLabel><input id="f-actorId" class="input" bind:value={f.actorId} /></div>
        <div class="field"><FieldLabel for="f-targetType" help={t('help.audit.targetType')}>{t('ev.target')} · {t('ev.type')}</FieldLabel><input id="f-targetType" class="input" bind:value={f.targetType} placeholder="order" /></div>
        <div class="field"><FieldLabel for="f-targetId" help={t('help.audit.targetId')}>{t('ev.target')} · {t('common.id')}</FieldLabel><input id="f-targetId" class="input" bind:value={f.targetId} /></div>
        <div class="field"><FieldLabel for="f-requestId" help={t('help.audit.requestId')}>{t('ev.requestId')}</FieldLabel><input id="f-requestId" class="input" bind:value={f.requestId} /></div>
        <div class="field"><FieldLabel for="f-ip" help={t('help.audit.ip')}>{t('common.ip')}</FieldLabel><input id="f-ip" class="input" bind:value={f.ip} /></div>
        <div class="field"><FieldLabel for="f-from" help={t('help.audit.from')}>{t('ev.from')}</FieldLabel><input id="f-from" class="input" type="datetime-local" bind:value={f.from} /></div>
        <div class="field"><FieldLabel for="f-to" help={t('help.audit.to')}>{t('ev.to')}</FieldLabel><input id="f-to" class="input" type="datetime-local" bind:value={f.to} /></div>
        <div class="field"><FieldLabel for="f-rfrom" help={t('help.audit.receivedFrom')}>{t('ev.receivedFrom')}</FieldLabel><input id="f-rfrom" class="input" type="datetime-local" bind:value={f.receivedFrom} /></div>
        <div class="field"><FieldLabel for="f-rto" help={t('help.audit.receivedTo')}>{t('ev.receivedTo')}</FieldLabel><input id="f-rto" class="input" type="datetime-local" bind:value={f.receivedTo} /></div>
        <div class="field"><FieldLabel for="f-order" help={t('help.audit.order')}>{t('ev.order')}</FieldLabel><select id="f-order" class="select" bind:value={f.order}><option value="">{t('ev.order.seq')}</option><option value="at">{t('ev.order.at')}</option></select></div>
        <div class="field" style="justify-content:end"><button class="btn" onclick={clearFilters} disabled={!active}><Icon name="x" size={14} /> {t('ev.clear')}</button></div>
      </div>
    {/if}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if list.loading && !items.length}<Skeleton rows={8} />
      {:else if !items.length}<Empty icon="history" title={t('ev.emptyTitle')} desc={t('ev.emptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('common.at')}</th><th>{t('ev.action')}</th><th>{t('ev.outcome')}</th><th>{t('ev.actor')}</th><th class="hide-m">{t('ev.target')}</th><th class="hide-m">{t('ev.source')}</th><th class="hide-m">{t('common.ip')}</th></tr></thead>
          <tbody>
            {#each items as e (e.id)}
              <LinkRow href={`/atc-audit/${sid}/events/${e.id}`}>
                {#snippet lead()}<td style="white-space:nowrap"><Time value={e.at} /></td>{/snippet}
                {#snippet primary()}<code class="nowrap {e.outcome !== 'success' ? 'danger-text' : ''}">{e.action}</code>{/snippet}
                <td><StatusBadge status={e.outcome} label={t(`ev.${e.outcome}`)} /></td>
                <td class="mono small truncate" style="max-width:180px" title={e.actor?.name ?? ''}>{party(e.actor)}</td>
                <td class="mono small truncate hide-m" style="max-width:180px">{party(e.target)}</td>
                <td class="small hide-m">{e.source}</td>
                <td class="mono small hide-m">{e.ip ?? '–'}</td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore {cursor} busy={more} onmore={loadMore} />
      {/if}
  </Panel>
</Page>

<Dialog help={t('help.dialog.auditExport')} open={exportOpen} title={t('ev.exportTitle')} onclose={() => { exportOpen = false; }}>
  <p class="small muted" style="margin-bottom:12px">{t('ev.exportDesc')}</p>
  <p class="small" style="margin-bottom:12px">{active ? t('ev.activeFilters', { n: active }) : t('ev.noFilters')}</p>
  <div class="stack">
    <div class="field"><FieldLabel for="fmt" help={t('help.audit.format')}>{t('ev.format')}</FieldLabel>
      <select id="fmt" class="select" bind:value={format}><option value="ndjson">NDJSON</option><option value="csv">CSV</option></select></div>
    <div class="field"><FieldLabel for="exp-rows" help={t('help.audit.exportRows')}>{t('ev.exportRows')}</FieldLabel>
      <input id="exp-rows" class="input" type="number" min="1" max="1000000" step="1" bind:value={exportRows} /></div>
    <div class="field"><FieldLabel for="exp-cursor" help={t('help.audit.exportCursor')}>{t('ev.exportResume')}</FieldLabel>
      <input id="exp-cursor" class="input mono" bind:value={resume} maxlength="4096" placeholder={t('ev.exportFromStart')} autocomplete="off" /></div>
    {#if exported}
      <div class="export-result" role="status">
        <p class="small no-margin">{t('ev.exportDone', { n: fmt.int(exported.rows), name: exported.name })}</p>
        {#if exported.nextCursor && exported.rows >= exported.asked}
          <p class="small muted no-margin">{t('ev.exportMore')}</p>
          <div class="row"><code class="mono small truncate grow" title={exported.nextCursor}>{exported.nextCursor}</code><CopyButton text={exported.nextCursor} />
            <button class="btn sm" onclick={() => { resume = exported?.nextCursor ?? ''; exported = null; }}>{t('ev.exportContinue')}</button></div>
        {:else}<p class="small muted no-margin">{t('ev.exportEnd')}</p>{/if}
      </div>
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => { exportOpen = false; }}>{t('common.close')}</button>
    <button class="btn primary" onclick={runExport} disabled={exporting}><Icon name="download" size={16} /> {exporting ? t('common.loading') : t('ev.download')}</button>
  {/snippet}
</Dialog>

<style>
  .count { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--accent); color: #fff; font-size: .7rem; font-weight: 700; margin-left: 4px; }
  .btn.primary .count { background: #fff; color: var(--accent); }
  .filters { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; padding: 14px 20px; border-bottom: 1px solid var(--border); background: var(--surface-2); }
  .filters > * { min-width: 0; }
  .export-result { display: grid; gap: 8px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); }
  .export-result p { margin: 0; }
  @media (max-width: 900px) { .filters { padding: 12px 14px; } }
</style>
