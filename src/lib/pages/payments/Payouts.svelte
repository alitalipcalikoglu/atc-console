<script>
  /** Money leaving Stripe: the live provider balance against the ledger net per currency, and the mirrored payouts. */
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-payments`);
  const balance = new Resource(() => api.get(`${base}/balance`));
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  /** @type {string|null} */ let syncedAt = $state(null);
  let more = $state(false);
  const list = new Resource(async () => { const r = /** @type {any} */ (await api.get(`${base}/payouts?limit=50`)); items = r.items; cursor = r.nextCursor; syncedAt = r.syncedAt; return r; });
  $effect(() => { balance.load(); list.load(); });
  function refresh() { balance.load(); list.load(); }
  async function loadMore() {
    more = true;
    try { const r = /** @type {any} */ (await api.get(`${base}/payouts?limit=50&cursor=${encodeURIComponent(cursor ?? '')}`)); items = [...items, ...r.items]; cursor = r.nextCursor; } catch (e) { toasts.error(e); } finally { more = false; }
  }
  const bal = $derived(/** @type {any} */ (balance.data));
  /** @param {number} delta */
  const deltaClass = (delta) => (delta === 0 ? '' : delta < 0 ? 'danger-text' : 'ok-text');
</script>

<Page help={t('help.page.paymentsPayouts')} docs={sid} title={t('pm.payouts')} desc={t('pm.payoutsDesc')} back="/atc-payments/{sid}">
  {#snippet actions()}
    <button class="btn icon" onclick={refresh} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <div class="stack">
    <Panel title={t('pm.providerBalance')} flush>
      {#snippet aside()}{#if bal}<span class="small muted">{t('pm.checkedAt')} <Time value={bal.checkedAt} /></span>{/if}{/snippet}
      {#if balance.error}<ErrorBox error={balance.error} onretry={() => balance.load()} />
      {:else if !bal}<Skeleton rows={2} />
      {:else if !bal.currencies.length}<Empty icon="card" title={t('pm.noLedger')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.currency')}</th><th>{t('pm.available')}</th><th class="hide-m">{t('pm.pendingBalance')}</th><th>{t('pm.ledgerNet')}</th><th>{t('pm.delta')}</th></tr></thead>
          <tbody>{#each bal.currencies as b (b.currency)}<tr>
            <td class="mono small">{b.currency.toUpperCase()}</td>
            <td class="small nowrap">{fmt.money(b.provider.available, b.currency)}</td>
            <td class="small nowrap hide-m">{fmt.money(b.provider.pending, b.currency)}</td>
            <td class="small nowrap">{fmt.money(b.ledgerNet, b.currency)}</td>
            <td class="nowrap {deltaClass(b.delta)}">{fmt.money(b.delta, b.currency)}</td>
          </tr>{/each}</tbody>
        </table></div>
        <p class="small muted hint">{t('pm.deltaHint')}</p>
      {/if}
    </Panel>
    <Panel title={t('pm.payouts')} flush>
      {#snippet aside()}<span class="small muted">{t('pm.syncedAt')} {#if syncedAt}<Time value={syncedAt} />{:else}{t('pm.never')}{/if}</span>{/snippet}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if !list.data}<Skeleton rows={4} />
      {:else if !items.length}<Empty icon="download" title={t('pm.noPayouts')} desc={t('pm.noPayoutsDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.amount')}</th><th>{t('pm.status')}</th><th class="hide-m">{t('pm.payoutType')}</th><th>{t('pm.arrival')}</th><th class="hide-m">{t('pm.created')}</th></tr></thead>
          <tbody>{#each items as po (po.id)}<tr>
            <td class="nowrap">{fmt.money(po.amount, po.currency)}<div class="xs faint mono">{po.id}</div></td>
            <td><StatusBadge status={po.status} label={t(`pm.po.${po.status}`)} /></td>
            <td class="hide-m small">{po.type ?? '–'}{#if po.method && po.method !== 'standard'}&nbsp;· {po.method}{/if}</td>
            <td class="small nowrap">{#if po.arrivalDate}<Time value={po.arrivalDate} mode="absolute" />{:else}–{/if}</td>
            <td class="hide-m small nowrap"><Time value={po.createdAt} /></td>
          </tr>{/each}</tbody>
        </table></div>
        <LoadMore {cursor} busy={more} onmore={loadMore} />
      {/if}
    </Panel>
  </div>
</Page>

<style>
  .hint { margin: 0; padding: 10px 16px 14px; }
</style>
