<script>
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import SubscriptionForm from './SubscriptionForm.svelte';
  import SecretDialog from './SecretDialog.svelte';
  import DeliveryTable from './DeliveryTable.svelte';
  import { WebhookFilter } from '#lib/client/webhook-filter.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-webhook-out/subscriptions/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  $effect(() => { res.load(); });
  const d = $derived(/** @type {any} */ (res.data));
  const s = $derived(d?.subscription);
  /** @type {any[]} */ let extra = $state([]);
  /** @type {string|null} */ let before = $state(null);
  let moreBusy = $state(false);
  $effect(() => { if (d) { extra = []; before = d.deliveriesNextCursor; } });
  const all = $derived([...(d?.deliveries ?? []), ...extra]);
  async function loadMore() {
    moreBusy = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-webhook-out/deliveries?subscription=${encodeURIComponent(id)}&limit=20&cursor=${before}`)); extra = [...extra, ...r.items]; before = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { moreBusy = false; }
  }
  let busy = $state(false);
  /** @param {() => Promise<unknown>} fn @param {string|null} ok */
  async function run(fn, ok) {
    busy = true;
    try { await fn(); if (ok) toasts.ok(ok); await res.load(); } catch (err) { toasts.error(err); } finally { busy = false; }
  }
  /** @type {'delete'|'pause'|'rotate'|null} */ let confirm = $state(null);
  let editOpen = $state(false);
  let replayOpen = $state(false);
  let replayFrom = $state('');
  let replayTo = $state('');
  /** Pages queued so far, with the cursor of the next one. @type {{ scanned: number, queued: number, nextCursor: string|null }|null} */ let replayResult = $state(null);
  /** @type {string|null} */ let secret = $state(null);
  /** @type {string|null} */ let secretUntil = $state(null);
  /** @param {Record<string, unknown>} patch */
  async function save(patch) {
    if (!Object.keys(patch).length) { toasts.info(t('wh.noChanges')); editOpen = false; return; }
    // A receiver moved to another origin loses the stored credential and headers it was not given again; the service says which.
    await run(async () => {
      const r = /** @type {any} */ (await api.patch(base, patch));
      if (r?.authDropped) toasts.info(t('wh.authDropped'));
      if (r?.headersDropped?.length) toasts.info(t('wh.headersDropped', { names: r.headersDropped.join(', ') }));
    }, t('wh.updated'));
    editOpen = false;
  }
  // Bulk redelivery of a window: dialog for the window, confirmation before the receiver gets traffic, result with a cursor to continue.
  let bulkOpen = $state(false);
  let bulkConfirm = $state(false);
  let bulkSince = $state('');
  let bulkUntil = $state('');
  let bulkTypes = $state('');
  /** @type {{ scanned: number, queued: number, skipped: number, nextCursor: string|null }|null} */ let bulkResult = $state(null);
  const bulkValid = $derived(Boolean(bulkSince) && !Number.isNaN(Date.parse(bulkSince)) && (!bulkUntil || Date.parse(bulkUntil) > Date.parse(bulkSince)));
  /** @param {string|null} cursor */
  async function redeliverBulk(cursor) {
    const types = [...new Set(bulkTypes.split('\n').map((l) => l.trim()).filter(Boolean))];
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post(`${base}/redeliver`, { since: toIso(bulkSince), ...(bulkUntil ? { until: toIso(bulkUntil) } : {}), ...(types.length ? { types } : {}), limit: 1000, ...(cursor ? { cursor } : {}) }));
      bulkResult = { scanned: (bulkResult?.scanned ?? 0) + r.scanned, queued: (bulkResult?.queued ?? 0) + r.queued, skipped: (bulkResult?.skipped ?? 0) + r.skipped, nextCursor: r.nextCursor ?? null };
      toasts.ok(t('wh.redeliveredBulk', { queued: r.queued, skipped: r.skipped, scanned: r.scanned }));
      bulkConfirm = false;
      await res.load();
    } catch (e) { toasts.error(e); } finally { busy = false; }
  }
  const retrySummary = $derived(s?.retry ? `${s.retry.maxAttempts} × ${s.retry.backoffBaseSec}s…${s.retry.backoffCapSec}s` : t('wh.serverDefault'));
  const pause = () => run(() => api.patch(base, { enabled: false }), t('wh.pausedOk')).then(() => { confirm = null; });
  const resume = () => run(() => api.patch(base, { enabled: true }), t('wh.resumed'));
  const sendTest = () => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/test`, {})); toasts.ok(t('wh.testQueued', { id: r.delivery.id })); }, null);
  const rotate = () => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/rotate`, {})); secret = r.secret; secretUntil = r.previousValidUntil; }, t('wh.rotated')).then(() => { confirm = null; });
  /** Local datetime input → ISO; the window end is optional. */
  const toIso = (/** @type {string} */ v) => (v ? new Date(v).toISOString() : undefined);
  const replayValid = $derived(Boolean(replayFrom) && !Number.isNaN(Date.parse(replayFrom)) && (!replayTo || Date.parse(replayTo) > Date.parse(replayFrom)));
  /** One page of the window; the dialog stays open while more events remain. @param {string|null} cursor */
  const replay = (cursor) => run(async () => {
    const r = /** @type {any} */ (await api.post(`${base}/replay`, { from: toIso(replayFrom), ...(replayTo ? { to: toIso(replayTo) } : {}), limit: 1000, ...(cursor ? { cursor } : {}) }));
    replayResult = { scanned: (replayResult?.scanned ?? 0) + r.scanned, queued: (replayResult?.queued ?? 0) + r.queued, nextCursor: r.nextCursor ?? null };
    toasts.ok(t('wh.replayed', { n: r.queued }));
    if (replayResult.nextCursor === null) replayOpen = false;
  }, null);
  const headerCount = $derived(s ? Object.keys(s.headers ?? {}).length : 0);
</script>

<Page help={t('help.page.webhookSubscription')} docs={sid} title={s ? s.name : t('wh.subscription')} back="/atc-webhook-out/{sid}">
  {#snippet actions()}
    {#if s && session.isAdmin}
      <button class="btn primary" onclick={sendTest} disabled={busy}><Icon name="webhook" size={16} /><span class="hide-m"> {t('wh.test')}</span></button>
      <button class="btn" onclick={() => { editOpen = true; }} disabled={busy}><Icon name="settings" size={16} /><span class="hide-m"> {t('wh.edit')}</span></button>
      {#if s.status === 'active'}<button class="btn" onclick={() => { confirm = 'pause'; }} disabled={busy}><Icon name="pause" size={16} /><span class="hide-m"> {t('wh.pause')}</span></button>
      {:else}<button class="btn" onclick={resume} disabled={busy}><Icon name="check" size={16} /><span class="hide-m"> {t('wh.resume')}</span></button>{/if}
      <RowMenu label={t('common.actions')} items={[
        { label: t('wh.replay'), icon: 'history', run: () => { replayFrom = ''; replayTo = ''; replayResult = null; replayOpen = true; } },
        { label: t('wh.redeliverBulk'), icon: 'undo', run: () => { bulkSince = ''; bulkUntil = ''; bulkTypes = ''; bulkResult = null; bulkOpen = true; } },
        { label: t('wh.rotate'), icon: 'key', run: () => { confirm = 'rotate'; } },
        { label: t('wh.delete'), icon: 'trash', danger: true, run: () => { confirm = 'delete'; } },
      ]} />
    {/if}
    <button class="btn icon" onclick={() => res.load()} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !s}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row wrap" style="margin-bottom:12px">
          <StatusBadge status={s.status} label={t(`wh.status.${s.status}`)} />
          {#if s.lastStatus}<StatusBadge status={s.lastStatus} label="{t('wh.lastDelivery')}: {t(`wh.dstatus.${s.lastStatus}`)}" />{/if}
          {#if s.consecutiveFailures}<span class="badge danger">{t('wh.consecutiveFailures')}: {s.consecutiveFailures}</span>{/if}
        </div>
        {#if s.status === 'disabled'}<p class="small danger-text" style="margin-bottom:12px">{t('wh.disabledNote', { n: s.consecutiveFailures })}</p>{/if}
        {#if s.description}<p style="margin-bottom:12px">{s.description}</p>{/if}
        <dl class="kv">
          <dt>{t('wh.url')}</dt><dd class="row" style="min-width:0"><span class="mono truncate" title={s.url}>{s.url}</span><CopyButton text={s.url} /></dd>
          <dt>{t('wh.eventPatterns')}</dt><dd><span class="row wrap" style="gap:4px">{#each s.events as p (p)}<span class="badge plain mono">{p}</span>{/each}</span></dd>
          {#if headerCount}<dt>{t('wh.headers')}</dt><dd class="mono small">{#each Object.entries(s.headers) as [k, v] (k)}<div class="truncate">{k}: {v}</div>{/each}</dd>{/if}
          <dt>{t('wh.policies')}</dt><dd class="small">{t('wh.retryPolicy')}: {retrySummary} · {t('wh.timeout')}: {s.timeoutMs ? fmt.ms(s.timeoutMs) : t('wh.serverDefault')} · {t('wh.maxPerSecond')}: {s.maxPerSecond ? t('wh.perSecond', { n: s.maxPerSecond }) : t('wh.unlimited')}</dd>
          {#if s.filter?.length}<dt>{t('wh.filter')}</dt><dd><span class="small muted">{t('wh.rulesCount', { n: s.filter.length })}</span><pre class="result">{WebhookFilter.render(s.filter)}</pre></dd>{/if}
          <dt>{t('wh.auth')}</dt><dd class="small">{#if s.auth}<span class="badge plain">{t(`wh.auth.${s.auth.type}`)}</span> <StatusBadge status="active" label={t('wh.authSet')} />{#if s.auth.username}&nbsp;· <span class="mono">{s.auth.username}</span>{/if}{#if s.auth.clientId}&nbsp;· <span class="mono">{s.auth.clientId}</span>{/if}{#if s.auth.tokenUrl}&nbsp;· <span class="mono truncate" style="display:inline-block;max-width:260px;vertical-align:bottom" title={s.auth.tokenUrl}>{s.auth.tokenUrl}</span>{/if}{:else}<span class="faint">{t('wh.authNotSet')}</span>{/if}</dd>
          <dt>{t('wh.lastDelivery')}</dt><dd>{#if s.lastDeliveryAt}<Time value={s.lastDeliveryAt} mode="absolute" /> <span class="faint small">(<Time value={s.lastDeliveryAt} />)</span>{:else}<span class="faint">{t('wh.never')}</span>{/if}</dd>
          {#if s.secretRotatedUntil && Date.parse(s.secretRotatedUntil) > Date.now()}<dt>{t('wh.rotate')}</dt><dd class="small">{t('wh.secretPrev', { until: fmt.dateTime(s.secretRotatedUntil) })}</dd>{/if}
          <dt>{t('sl.createdBy')}</dt><dd><span class="mono small">{s.createdBy}</span> · <Time value={s.createdAt} mode="absolute" /> · {t('common.updated')} <Time value={s.updatedAt} /></dd>
        </dl>
      </div></div>

      <Panel title={t('wh.deliveries')} flush>
        {#if !all.length}<Empty icon="history" title={t('wh.noDeliveries')} />
        {:else}
          <DeliveryTable {sid} items={all} showSubscription={false} />
          <LoadMore cursor={before} busy={moreBusy} onmore={loadMore} />
        {/if}
      </Panel>
    </div>
  {/if}
</Page>

<SubscriptionForm open={editOpen} initial={s} busy={busy} onsubmit={save} onclose={() => { editOpen = false; }} />
<SecretDialog {secret} previousValidUntil={secretUntil} onclose={() => { secret = null; secretUntil = null; }} />
<Dialog help={t('help.dialog.whReplay')} open={replayOpen} title={t('wh.replay')} onclose={() => { replayOpen = false; }}>
  <p class="small muted" style="margin:0 0 12px">{t('wh.replayDesc')}</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px">
    <div class="field"><FieldLabel for="rp-from" help={t('help.wh.replayFrom')}>{t('wh.replayFrom')}</FieldLabel><input id="rp-from" class="input" type="datetime-local" bind:value={replayFrom} required disabled={replayResult !== null} /></div>
    <div class="field"><FieldLabel for="rp-to" help={t('help.wh.replayTo')}>{t('wh.replayTo')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="rp-to" class="input" type="datetime-local" bind:value={replayTo} disabled={replayResult !== null} /><span class="hint">{t('wh.replayToHint')}</span></div>
  </div>
  {#if replayResult}<p class="small" style="margin:12px 0 0">{t('wh.replayProgress', { queued: replayResult.queued, scanned: replayResult.scanned })} {t('wh.redeliverMore')}</p>{/if}
  {#snippet footer()}
    <button class="btn" onclick={() => { replayOpen = false; }} disabled={busy}>{t(replayResult === null ? 'common.cancel' : 'common.close')}</button>
    {#if replayResult === null}<button class="btn primary" onclick={() => replay(null)} disabled={busy || !replayValid}>{t('wh.replay')}</button>
    {:else}<button class="btn primary" onclick={() => replay(replayResult?.nextCursor ?? null)} disabled={busy}>{t('wh.continue')}</button>{/if}
  {/snippet}
</Dialog>
<Dialog help={t('help.dialog.whRedeliver')} open={bulkOpen} title={t('wh.redeliverBulk')} onclose={() => { bulkOpen = false; }}>
  <p class="small muted" style="margin:0 0 12px">{t('wh.redeliverBulkDesc')}</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px">
    <div class="field"><FieldLabel for="rb-since" help={t('help.wh.redeliverSince')}>{t('wh.redeliverSince')}</FieldLabel><input id="rb-since" class="input" type="datetime-local" bind:value={bulkSince} required disabled={bulkResult !== null} /></div>
    <div class="field"><FieldLabel for="rb-until" help={t('help.wh.redeliverUntil')}>{t('wh.redeliverUntil')}</FieldLabel><input id="rb-until" class="input" type="datetime-local" bind:value={bulkUntil} disabled={bulkResult !== null} /></div>
  </div>
  <div class="field" style="margin-top:12px"><FieldLabel for="rb-types" help={t('help.wh.redeliverTypes')}>{t('wh.redeliverTypes')}</FieldLabel><textarea id="rb-types" class="textarea mono" rows="2" bind:value={bulkTypes} placeholder="order.paid" disabled={bulkResult !== null}></textarea><span class="hint">{t('wh.redeliverTypesHint')}</span></div>
  {#if bulkResult}<p class="small" style="margin:12px 0 0">{t('wh.redeliveredBulk', { queued: bulkResult.queued, skipped: bulkResult.skipped, scanned: bulkResult.scanned })}{#if bulkResult.nextCursor !== null} {t('wh.redeliverMore')}{/if}</p>{/if}
  {#snippet footer()}
    <button class="btn" onclick={() => { bulkOpen = false; }} disabled={busy}>{t('common.close')}</button>
    {#if bulkResult === null}<button class="btn primary" onclick={() => { bulkConfirm = true; }} disabled={busy || !bulkValid}>{t('wh.redeliverBulk')}</button>
    {:else if bulkResult.nextCursor !== null}<button class="btn primary" onclick={() => redeliverBulk(bulkResult?.nextCursor ?? null)} disabled={busy}>{t('wh.continue')}</button>{/if}
  {/snippet}
</Dialog>
<Confirm open={bulkConfirm} title={t('wh.redeliverBulk')} message={t('wh.redeliverConfirm')} danger irreversible={false} confirmLabel={t('wh.redeliverBulk')} busy={busy} onconfirm={() => redeliverBulk(null)} oncancel={() => { bulkConfirm = false; }} />
<Confirm open={confirm === 'pause'} title={t('wh.pause')} message={t('wh.pauseDesc')} confirmLabel={t('wh.pause')} busy={busy} onconfirm={pause} oncancel={() => { confirm = null; }} />
<Confirm open={confirm === 'rotate'} title={t('wh.rotate')} message={t('wh.rotateDesc')} danger confirmLabel={t('wh.rotate')} busy={busy} onconfirm={rotate} oncancel={() => { confirm = null; }} />
<Confirm open={confirm === 'delete'} title={t('wh.delete')} message={t('wh.deleteDesc')} danger typeWord={s?.name} confirmLabel={t('common.delete')} busy={busy} onconfirm={() => run(async () => { await api.delete(base); Navigation.follow(`/atc-webhook-out/${sid}`); }, t('wh.deleted'))} oncancel={() => { confirm = null; }} />
