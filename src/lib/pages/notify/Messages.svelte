<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import Confirm from '#lib/components/Confirm.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), summary.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  const STATUSES = ['', 'scheduled', 'queued', 'processing', 'sent', 'failed', 'cancelled'];
  const TEMPLATE_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const q = route.url.searchParams;
  let status = $state(q.get('status') ?? '');
  // Filters travel in the URL so a filtered view can be shared; notify applies them with AND.
  let template = $state(q.get('template') ?? '');
  let toAddr = $state(q.get('to') ?? '');
  let from = $state(q.get('from') ?? '');
  let toDate = $state(q.get('to_date') ?? '');
  /** A `datetime-local` value as the ISO instant notify expects; empty or unparsable → no filter. @param {string} local */
  const iso = (local) => { const ms = Date.parse(local); return local && Number.isFinite(ms) ? new Date(ms).toISOString() : ''; };
  const filterQuery = $derived([
    status ? `&status=${status}` : '',
    TEMPLATE_RE.test(template.trim()) ? `&template=${template.trim()}` : '',
    EMAIL_RE.test(toAddr.trim()) ? `&to=${encodeURIComponent(toAddr.trim().toLowerCase())}` : '',
    iso(from) ? `&from=${encodeURIComponent(iso(from))}` : '',
    iso(toDate) ? `&to_date=${encodeURIComponent(iso(toDate))}` : '',
  ].join(''));
  const filtered = $derived(Boolean(status || template.trim() || toAddr.trim() || from || toDate));
  /** @type {any[]} */
  let items = $state([]);
  /** @type {string|null} */
  let cursor = $state(null);
  let more = $state(false);
  const summary = new Resource(() => api.get(`/services/${sid}/status`));
  const list = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-notify/messages?limit=50${filterQuery}`));
    items = r.items; cursor = r.nextCursor; return r;
  });
  const timer = new FilterTimer(250);
  $effect(() => { filterQuery; Navigation.replaceQuery(route.url, { status, template: template.trim(), to: toAddr.trim(), from, to_date: toDate }); timer.schedule(() => list.load()); return () => timer.cancel(); });
  $effect(() => { summary.load(); });
  function clearFilters() { status = ''; template = ''; toAddr = ''; from = ''; toDate = ''; }
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-notify/messages?limit=50${filterQuery}&cursor=${encodeURIComponent(cursor ?? '')}`)); items = [...items, ...r.items]; cursor = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { more = false; }
  }
  /** @param {any} m */
  async function retry(m) {
    try { const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-notify/messages/${m.id}/retry`)); items = items.map((x) => (x.id === m.id ? r : x)); toasts.ok(t('notify.retryDone')); summary.load(); }
    catch (e) { toasts.error(e); }
  }
  const cancellable = (/** @type {any} */ m) => m.status === 'scheduled' || m.status === 'queued';
  /** @type {any|null} */ let cancelling = $state(null);
  let actionBusy = $state(false);
  async function cancel() {
    if (!cancelling) return;
    actionBusy = true;
    const id = cancelling.id;
    try { const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-notify/messages/${id}/cancel`)); items = items.map((x) => (x.id === id ? r : x)); toasts.ok(t('notify.cancelled')); cancelling = null; summary.load(); }
    catch (e) { toasts.error(e); } finally { actionBusy = false; }
  }
  // Bulk retry: every failed message (of the filtered template when one is set), up to 500 per run.
  let retryAllOpen = $state(false);
  const retryTemplate = $derived(TEMPLATE_RE.test(template.trim()) ? template.trim() : null);
  async function retryAll() {
    actionBusy = true;
    try {
      const r = /** @type {{ retried: number, stoppedByQuota: boolean }} */ (await api.post(`/services/${sid}/atc-notify/messages/retry`, { status: 'failed', limit: 500, ...(retryTemplate ? { template: retryTemplate } : {}) }));
      toasts.ok(t(r.stoppedByQuota ? 'notify.retryAllQuota' : 'notify.retryAllDone', { n: fmt.int(r.retried) })); retryAllOpen = false; list.load(); summary.load();
    } catch (e) { toasts.error(e); } finally { actionBusy = false; }
  }

  // Send dialog
  let sendOpen = $state(false);
  let sendBusy = $state(false);
  /** @type {any[]} */
  let templates = $state([]);
  let tplName = $state('generic');
  let to = $state('');
  let dataText = $state('');
  let dataError = $state('');
  const tpl = $derived(templates.find((x) => x.name === tplName));
  async function openSend() {
    sendOpen = true;
    if (!templates.length) {
      try { templates = /** @type {{ items: any[] }} */ (await api.get(`/services/${sid}/atc-notify/templates`)).items; } catch (e) { toasts.error(e); }
    }
    fillSample();
  }
  function fillSample() {
    const schema = tpl?.schema;
    /** @type {Record<string, unknown>} */
    const sample = {};
    for (const [k, v] of Object.entries(/** @type {Record<string, any>} */ (schema?.properties ?? {}))) {
      if (k === 'locale') { sample[k] = i18n.lang; continue; }
      if (v.type === 'integer') sample[k] = v.minimum ?? 1;
      else if (v.type === 'array') sample[k] = ['…'];
      else if (v.type === 'object') sample[k] = Object.fromEntries(Object.keys(v.properties ?? {}).map((p) => [p, p === 'url' ? 'https://example.com' : '…']));
      else if (v.format === 'uri' || /url/i.test(k)) sample[k] = 'https://example.com/';
      else sample[k] = k === 'appName' ? 'Console' : '…';
    }
    dataText = JSON.stringify(sample, null, 2);
  }
  $effect(() => { tplName; if (sendOpen) fillSample(); });
  async function send() {
    let data;
    try { data = JSON.parse(dataText); dataError = ''; } catch { dataError = t('notify.invalidJson'); return; }
    sendBusy = true;
    try {
      const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-notify/messages`, { channel: 'email', template: tplName, to: to.split(',').map((s) => s.trim()).filter(Boolean), data }));
      toasts.ok(t('notify.sendDone', { id: Fmt.short(r.id) })); sendOpen = false; list.load(); summary.load();
    } catch (e) { toasts.error(e); } finally { sendBusy = false; }
  }
  const svc = $derived(services.get(sid));
  const m = $derived(summary.data?.summary);
  const failedCount = $derived(Number(m?.failed ?? 0));
</script>

<Page help={t('help.page.notify')} docs={sid} title={svc?.label ?? t('notify.title')} desc={t('notify.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    <a class="btn icon" href="/atc-notify/{sid}/templates" aria-label={t('notify.templates')} title={t('notify.templates')}><Icon name="file" size={16} /></a>
    <a class="btn icon" href="/atc-notify/{sid}/suppressions" aria-label={t('notify.suppressions')} title={t('notify.suppressions')}><Icon name="shield" size={16} /></a>
    {#if session.isAdmin}<button class="btn" onclick={() => { retryAllOpen = true; }} disabled={!failedCount} aria-label={t('notify.retryAll')} title={t('notify.retryAll')}><Icon name="undo" size={16} /><span class="hide-m"> {t('notify.retryAll')}</span></button>{/if}
    {#if session.isAdmin}<button class="btn primary" onclick={openSend} aria-label={t('notify.send')} title={t('notify.send')}><Icon name="mail" size={16} /><span class="hide-m"> {t('notify.send')}</span></button>{/if}
    <button class="btn icon" onclick={refreshNow} disabled={service.inFlight} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <ServiceTabs type="atc-notify" {sid} />
  <PollStats {sid} />
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:20px">
    <Stat label={t('notify.queued')} value={fmt.int(m?.queued)} />
    <Stat label={t('notify.processing')} value={fmt.int(m?.processing)} />
    <Stat label={t('notify.sent')} value={fmt.int(m?.sent)} tone="ok" />
    <Stat label={t('notify.failed')} value={fmt.int(m?.failed)} tone={m?.failed ? 'danger' : ''} />
    <Stat label={t('notify.oldest')} value={fmt.duration(m?.oldestQueuedAgeSec)} tone={(m?.oldestQueuedAgeSec ?? 0) > 300 ? 'warn' : ''} />
  </div>

  <div class="filters" style="margin-bottom:12px">
    <div class="row"><input id="nf-template" class="input grow" type="search" placeholder="email-verification" aria-label={t('notify.template')} bind:value={template} /><HelpTip text={t('help.notify.filterTemplate')} for="nf-template" /></div>
    <div class="row"><input id="nf-to" class="input grow" type="search" inputmode="email" placeholder="a@example.com" aria-label={t('notify.to')} bind:value={toAddr} /><HelpTip text={t('help.notify.filterTo')} for="nf-to" /></div>
    <div class="row"><input id="nf-from" class="input grow" type="datetime-local" aria-label={t('notify.fromDate')} bind:value={from} /><HelpTip text={t('help.notify.filterFrom')} for="nf-from" /></div>
    <div class="row"><input id="nf-to-date" class="input grow" type="datetime-local" aria-label={t('notify.toDate')} bind:value={toDate} /><HelpTip text={t('help.notify.filterToDate')} for="nf-to-date" /></div>
    {#if filtered}<button class="btn" onclick={clearFilters}><Icon name="x" size={14} /> {t('common.clearFilters')}</button>{/if}
  </div>

  <Panel title={t('notify.messages')} flush>
    {#snippet aside()}<div class="seg">{#each STATUSES as s (s)}<button aria-pressed={status === s} onclick={() => { status = s; }}>{s ? t(`notify.${s}`) : t('common.all')}</button>{/each}</div>{/snippet}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if list.loading && !items.length}<Skeleton rows={6} />
      {:else if !items.length}<Empty title={t('notify.emptyTitle')} desc={t('notify.emptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('common.status')}</th><th>{t('notify.template')}</th><th class="hide-m">{t('notify.sender')}</th><th>{t('notify.to')}</th><th class="num">{t('notify.attempts')}</th><th class="hide-m">{t('common.created')}</th><th class="hide-m">{t('notify.sendAt')}</th><th class="hide-m">{t('notify.lastError')}</th><th></th></tr></thead>
          <tbody>
            {#each items as msg (msg.id)}
              <LinkRow href={`/atc-notify/${sid}/messages/${msg.id}`}>
                {#snippet lead()}<td><StatusBadge status={msg.status} label={t(`notify.${msg.status}`)} /></td>{/snippet}
                {#snippet primary()}<code>{msg.template}</code>{/snippet}
                <td class="hide-m small"><code>{msg.keyId}</code></td>
                <td class="truncate" style="max-width:220px">{msg.to.join(', ')}</td>
                <td class="num">{msg.attempts}/{msg.maxAttempts}</td>
                <td class="hide-m"><Time value={msg.createdAt} /></td>
                <td class="hide-m">{#if msg.sendAt}<Time value={msg.sendAt} />{:else}<span class="faint">–</span>{/if}</td>
                <td class="truncate small muted hide-m" style="max-width:260px" title={msg.lastError ?? ''}>{msg.lastError ?? ''}</td>
                <td style="white-space:nowrap">
                  {#if msg.status === 'failed' && session.isAdmin}<button class="btn sm" onclick={(e) => { e.stopPropagation(); retry(msg); }}><Icon name="refresh" size={14} /> {t('notify.retry')}</button>{/if}
                  {#if cancellable(msg) && session.isAdmin}<button class="btn sm" onclick={(e) => { e.stopPropagation(); cancelling = msg; }}><Icon name="x" size={14} /> {t('notify.cancel')}</button>{/if}
                </td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore {cursor} busy={more} onmore={loadMore} />
      {/if}
  </Panel>
</Page>

<Confirm open={cancelling !== null} title={t('notify.cancel')} message={t('notify.cancelDesc', { to: cancelling?.to.join(', ') ?? '' })} danger confirmLabel={t('notify.cancel')} busy={actionBusy} onconfirm={cancel} oncancel={() => { cancelling = null; }} />
<Confirm open={retryAllOpen} title={t('notify.retryAll')} message={retryTemplate ? t('notify.retryAllTplDesc', { template: retryTemplate, n: fmt.int(failedCount) }) : t('notify.retryAllDesc', { n: fmt.int(failedCount) })} confirmLabel={t('notify.retryAll')} busy={actionBusy} onconfirm={retryAll} oncancel={() => { retryAllOpen = false; }} />

<Dialog help={t('help.dialog.notifySend')} open={sendOpen} title={t('notify.sendTitle')} onclose={() => { sendOpen = false; }} wide>
  <p class="small muted" style="margin-bottom:12px">{t('notify.sendDesc')}</p>
  <div class="stack">
    <div class="field"><FieldLabel for="tpl" help={t('help.notify.template')}>{t('notify.template')}</FieldLabel>
      <select id="tpl" class="select" bind:value={tplName}>{#each templates as x (x.name)}<option value={x.name}>{x.name} — {x.description}</option>{/each}</select></div>
    <div class="field"><FieldLabel for="to" help={t('help.notify.to')}>{t('notify.to')}</FieldLabel><input id="to" class="input" type="text" placeholder="a@example.com, b@example.com" bind:value={to} /></div>
    <div class="field"><FieldLabel for="data" help={t('help.notify.data')}>{t('notify.data')}</FieldLabel><textarea id="data" class="textarea" rows="10" bind:value={dataText} aria-invalid={dataError ? 'true' : undefined}></textarea>{#if dataError}<span class="error">{dataError}</span>{/if}</div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => { sendOpen = false; }}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={send} disabled={sendBusy || !to.trim()}>{t('notify.send')}</button>
  {/snippet}
</Dialog>

<style>
  .filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; align-items: center; }
  .filters > * { min-width: 0; }
</style>
