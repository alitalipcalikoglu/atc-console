<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import { Paged } from '#lib/client/paged.svelte.js';
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** Payments service home: provider state, totals, ledger balance, payments by status and recent webhook events. */
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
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
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { untrack } from 'svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { services } from '#lib/client/services.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  const session = useSession();
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const service = $derived(poller.for(sid));
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-payments`);
  const stats = new Resource(() => api.get(`${base}/stats`));
  const events = new Paged(() => `${base}/provider-events?limit=10`, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const st = $derived(/** @type {any} */ (stats.data));
  const count = (/** @type {string[]} */ ks) => (st ? ks.reduce((a, k) => a + Number(st.byStatus[k] ?? 0), 0) : 0);
  const STATUSES = /** @type {const} */ (['', 'pending', 'processing', 'requires_capture', 'succeeded', 'partially_refunded', 'refunded', 'canceled']);
  /** A customer's payments only (`?customer=cst_…`, from the customer page). */
  const customer = $derived(route.url.searchParams.get('customer') ?? '');
  /** @type {string} */ let status = $state(STATUSES.includes(/** @type {any} */ (route.url.searchParams.get('status') ?? '')) ? route.url.searchParams.get('status') ?? '' : '');
  /** Search box: an address with @ matches the customer e-mail, anything else the "order" metadata value. */
  let search = $state(route.url.searchParams.get('q') ?? '');
  /** @param {string|null} c */
  const filter = () => { const term = search.trim(); return new URLSearchParams({ limit: '50', ...(status ? { status } : {}), ...(customer ? { customer } : {}), ...(term ? (term.includes('@') ? { email: term } : { metaKey: 'order', metaValue: term }) : {}) }).toString(); };
  const payments = new Paged(filter, (query, cursor) => api.get(`${base}/payments?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  $effect(() => service.subscribe(() => { stats.load(); events.load(); payments.load(); }));
  $effect(() => { stats.load(); events.load(); });
  $effect(() => { const s = status; const term = search; customer; untrack(() => { Navigation.replaceQuery(route.url, { status: s || null, q: term.trim() || null }); payments.load(); }); });
  const refreshNow = () => service.trigger();

  // ---- reconciliation with Stripe: a period, optionally repairing what differs
  let rcOpen = $state(false);
  let rcBusy = $state(false);
  const day = (/** @type {number} */ offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  let rcFrom = $state(day(-7));
  let rcTo = $state(day(1));
  let rcRepair = $state(false);
  let confirmRepair = $state(false);
  /** @type {any|null} */ let rcResult = $state(null);
  async function reconcile() {
    rcBusy = true;
    try {
      rcResult = await api.post(`${base}/reconciliation`, { from: `${rcFrom}T00:00:00.000Z`, to: `${rcTo}T00:00:00.000Z`, repair: rcRepair });
      if (rcResult.repaired) toasts.ok(t('pm.reconcileRepaired', { n: rcResult.repaired }));
      await payments.load();
    } catch (e) { failure.show(e); } finally { rcBusy = false; confirmRepair = false; }
  }
  const svc = $derived(services.get(sid));
  const volume = $derived(st ? st.volume24h.map((/** @type {any} */ v) => fmt.money(v.amount, v.currency)).join(' · ') : '');
</script>

<Page help={t('help.page.payments')} docs={sid} title={svc?.label ?? t('pm.title')} desc={t('pm.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    <a class="btn" href="/atc-payments/{sid}/disputes" aria-label={t('pm.disputes')} title={t('pm.disputes')}><Icon name="alert" size={16} /><span class="hide-m"> {t('pm.disputes')}</span>{#if st?.alerts?.disputesDueSoon}<span class="badge warn">{st.alerts.disputesDueSoon}</span>{/if}</a>
    {#if session.isAdmin}<button class="btn" onclick={() => { rcResult = null; rcOpen = true; }} aria-label={t('pm.reconcile')} title={t('pm.reconcile')}><Icon name="check" size={16} /><span class="hide-m"> {t('pm.reconcile')}</span></button>{/if}
    <RowMenu label={t('common.actions')} items={[
      { label: t('pm.customers'), icon: 'users', run: () => Navigation.follow(`/atc-payments/${sid}/customers`) },
      { label: t('pm.payouts'), icon: 'download', run: () => Navigation.follow(`/atc-payments/${sid}/payouts`) },
      { label: t('pm.ledger'), icon: 'list', run: () => Navigation.follow(`/atc-payments/${sid}/ledger`) },
      { label: st?.outbox?.dead ? `${t('outbox.title')} (${st.outbox.dead})` : t('outbox.title'), icon: 'webhook', run: () => Navigation.follow(`/atc-payments/${sid}/dead-events`) },
    ]} />
    <RefreshButton onclick={refreshNow} disabled={service.inFlight} />
  {/snippet}
  <ServiceTabs type="atc-payments" {sid} />
  <PollStats {sid} />
  {#if st?.alerts?.orphanIntents}<div class="orphans"><Notice tone="warn" icon="alert">{t('pm.orphanNotice', { n: st.alerts.orphanIntents })}</Notice></div>{/if}
  <div class="grid stat-row">
    <Stat label={t('pm.provider')} value={st ? (st.provider === 'stripe' ? 'Stripe' : t('pm.disabled')) : undefined} tone={st && st.provider !== 'stripe' ? 'warn' : ''} sub={st ? `${t('pm.webhooks')}: ${st.webhooks === 'enabled' ? t('pm.on') : t('pm.off')}${st.alerts?.webhookLastReceivedAt ? ` · ${t('pm.lastWebhook', { ago: fmt.relative(st.alerts.webhookLastReceivedAt) })}` : ''}` : undefined} />
    <Stat label={t('pm.paid')} value={st ? fmt.int(count(['succeeded', 'partially_refunded', 'refunded'])) : undefined} sub={volume ? `24 h: ${volume}` : undefined} />
    <Stat label={t('pm.open')} value={st ? fmt.int(count(['pending', 'processing', 'requires_capture'])) : undefined} sub={st && count(['requires_capture']) ? t('pm.toCapture', { n: count(['requires_capture']) }) : undefined} subTone={st && count(['requires_capture']) ? 'warn' : ''} />
    <Stat label={t('pm.outbox')} value={st ? fmt.int(st.outbox.pending) : undefined} tone={st?.outbox.dead ? 'danger' : ''} sub={st?.outbox.dead ? t('pm.outboxDead', { n: st.outbox.dead }) : st ? (st.webhookOut === 'enabled' ? t('pm.outboxOn') : t('pm.outboxOff')) : undefined} />
  </div>

  <div class="stack">
    <Panel title={t('pm.payments')} flush>
      {#snippet aside()}
        <input id="pm-search" class="input search" type="search" bind:value={search} placeholder={t('pm.search')} aria-label={t('pm.search')} title={t('pm.searchHint')} maxlength="254" /><HelpTip text={t('help.pm.search')} for="pm-search" />
        <div class="seg">{#each STATUSES as s (s)}<button aria-pressed={status === s} onclick={() => { status = s; }}>{s ? t(`pm.s.${s}`) : t('pm.all')}</button>{/each}</div>
      {/snippet}
      {#if customer}<p class="small muted chip">{t('pm.customer')}: <a class="mono" href="/atc-payments/{sid}/customers/{customer}">{customer}</a> · <a href="/atc-payments/{sid}">{t('pm.allCustomers')}</a></p>{/if}
      {#if payments.error}<ErrorBox error={payments.error} onretry={() => payments.load()} />
      {:else if payments.loading && !payments.items.length}<Skeleton rows={5} />
      {:else if !payments.items.length}<Empty icon="card" title={t('pm.empty')} desc={st && st.provider !== 'stripe' ? t('pm.emptyDisabled') : undefined} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.payment')}</th><th>{t('pm.amount')}</th><th>{t('pm.status')}</th><th class="hide-m">{t('pm.customer')}</th><th>{t('pm.created')}</th></tr></thead>
          <tbody>
            {#each payments.items as p (p.id)}
              <LinkRow href={`/atc-payments/${sid}/payments/${p.id}`}>
                {#snippet primary()}{p.description || '–'}<div class="xs faint mono">{p.id}</div>{/snippet}
                <td class="nowrap">{fmt.money(p.amount, p.currency)}{#if p.amountRefunded}<div class="xs faint">{t('pm.refundedShort', { amount: fmt.money(p.amountRefunded, p.currency) })}</div>{/if}</td>
                <td><StatusBadge status={p.status} label={t(`pm.s.${p.status}`)} /></td>
                <td class="hide-m small">{p.customerEmail ?? '–'}</td>
                <td class="small nowrap"><Time value={p.createdAt} /></td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore list={payments} />
      {/if}
    </Panel>

    <div class="grid two-cols">
      <Panel title={t('pm.balance')} flush>
        {#if stats.error && !st}<ErrorBox error={stats.error} onretry={() => stats.load()} />
        {:else if !st}<Skeleton rows={2} />
        {:else if !st.balance.length}<Empty icon="card" title={t('pm.noLedger')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('pm.currency')}</th><th>{t('pm.charged')}</th><th>{t('pm.refunded')}</th><th>{t('pm.net')}</th></tr></thead>
            <tbody>{#each st.balance as b (b.currency)}<tr><td class="mono small">{b.currency.toUpperCase()}</td><td class="small nowrap">{fmt.money(b.charged, b.currency)}</td><td class="small nowrap">{fmt.money(b.refunded, b.currency)}</td><td class="nowrap">{fmt.money(b.net, b.currency)}</td></tr>{/each}</tbody>
          </table></div>
        {/if}
      </Panel>
      <Panel title={t('pm.events')} flush>
        {#if events.error}<ErrorBox error={events.error} onretry={() => events.load()} />
        {:else if !events.items.length}<Empty icon="webhook" title={t('pm.noEvents')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('pm.eventType')}</th><th>{t('pm.outcome')}</th><th>{t('pm.received')}</th></tr></thead>
            <tbody>{#each events.items as e (e.id)}<tr><td class="mono small">{e.type}{#if e.detail}<div class="xs faint truncate detail" title={e.detail}>{e.detail}</div>{/if}</td><td><StatusBadge status={e.outcome} label={t(`pm.o.${e.outcome}`)} /></td><td class="small nowrap"><Time value={e.receivedAt} /></td></tr>{/each}</tbody>
          </table></div>
          <LoadMore list={events} />
        {/if}
      </Panel>
    </div>
  </div>
</Page>

<Dialog {failure} help={t('help.dialog.pmReconcile')} wide open={rcOpen} title={t('pm.reconcileTitle')} onclose={() => { rcOpen = false; }}>
  <div class="stack">
    <p class="small muted no-margin">{t('pm.reconcileDesc')}</p>
    <div class="grid two-dates">
      <div class="field"><FieldLabel for="rc-from" help={t('help.pm.from')}>{t('pm.from')}</FieldLabel><input id="rc-from" class="input" type="date" bind:value={rcFrom} /></div>
      <div class="field"><FieldLabel for="rc-to" help={t('help.pm.to')}>{t('pm.to')}</FieldLabel><input id="rc-to" class="input" type="date" bind:value={rcTo} /></div>
    </div>
    <CheckField id="rc-repair" bind:checked={rcRepair} help={t('help.pm.repair')}>{t('pm.repair')}</CheckField>
    {#if rcResult}
      <p class="small no-margin">{t('pm.reconcileDone', { n: rcResult.checked, m: rcResult.mismatches.length })}{rcResult.repaired ? ` · ${t('pm.reconcileRepaired', { n: rcResult.repaired })}` : ''}</p>
      {#if rcResult.truncated}<p class="small warn-text no-margin">{t('pm.reconcileMore')}</p>{/if}
      {#if !rcResult.mismatches.length}{#if !rcResult.orphans?.length && !rcResult.errors?.length && !rcResult.truncated}<p class="small ok-text no-margin">{t('pm.reconcileNone')}</p>{/if}
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.payment')}</th><th>{t('pm.local')}</th><th>{t('pm.stripe')}</th></tr></thead>
          <tbody>{#each rcResult.mismatches as m (m.id)}
            <LinkRow href={`/atc-payments/${sid}/payments/${m.id}`} primaryClass="mono xs">
              {#snippet primary()}{m.id}{/snippet}
              <td class="small">{t(`pm.s.${m.local.status}`)}</td><td class="small">{t(`pm.s.${m.provider.status}`)}</td>
            </LinkRow>{/each}</tbody>
        </table></div>
      {/if}
      {#if rcResult.provider?.truncated}<p class="small warn-text no-margin">{t('pm.orphansCut', { n: rcResult.provider.listed })}</p>{/if}
      {#if rcResult.orphans?.length}
        <h3 class="subhead">{t('pm.orphans')}</h3>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.stripe')}</th><th>{t('pm.amount')}</th><th>{t('pm.status')}</th></tr></thead>
          <tbody>{#each rcResult.orphans as o (o.providerId)}<tr>
            <td class="mono xs">{o.providerId}<div class="faint">{#if o.adopted}<a href="/atc-payments/{sid}/payments/{o.paymentId}">{o.paymentId}</a>{:else}{o.paymentId}{/if}</div></td>
            <td class="small nowrap">{fmt.money(o.amount, o.currency)}<div class="xs faint"><Time value={o.createdAt} /></div></td>
            <td><StatusBadge status={o.status} label={t(`pm.s.${o.status}`)} />{#if o.adopted}<div><StatusBadge status="ok" label={t('pm.adopted')} /></div>{/if}</td>
          </tr>{/each}</tbody>
        </table></div>
        <p class="small muted no-margin">{t('pm.orphansHint')}</p>
      {/if}
      {#if rcResult.errors?.length}
        <h3 class="subhead">{t('pm.reconcileErrors')}</h3>
        <ul class="errors small danger-text">{#each rcResult.errors as e, i (i)}<li><code>{e.step}</code>{#if e.id}&nbsp;<span class="mono xs">{e.id}</span>{/if} {e.message}</li>{/each}</ul>
      {/if}
    {/if}
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { rcOpen = false; }}>{t('common.close')}</button><button class="btn primary" onclick={() => { if (rcRepair) confirmRepair = true; else reconcile(); }} disabled={rcBusy || !rcFrom || !rcTo || rcFrom >= rcTo}>{t('pm.reconcileRun')}</button>{/snippet}
</Dialog>

<Confirm {failure} open={confirmRepair} title={t('pm.repairTitle')} message={t('pm.repairDesc', { from: rcFrom, to: rcTo })} danger confirmLabel={t('pm.repairTitle')} busy={rcBusy} onconfirm={reconcile} oncancel={() => { confirmRepair = false; }} />

<style>
  .search { max-width: 220px; margin-right: 8px; }
  .two-dates { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
  .no-margin { margin: 0; }
  .stat-row { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); margin-bottom: 20px; }
  .two-cols { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
  .detail { display: block; max-width: 220px; }
  .orphans { margin-bottom: 20px; }
  .errors { margin: 0; padding-left: 18px; overflow-wrap: anywhere; }
  .chip { margin: 0; padding: 10px 16px 0; }
</style>
