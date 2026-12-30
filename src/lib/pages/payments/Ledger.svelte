<script>
  /** The service's ledger: every money movement, newest first, and the balance per currency. */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const list = new Paged(() => `/services/${sid}/atc-payments/ledger?limit=50`, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  $effect(() => { list.load(); });
  const balance = $derived(/** @type {any[]} */ (list.data?.balance ?? []));
</script>

<Page help={t('help.page.paymentsLedger')} docs={sid} title={t('pm.ledger')} desc={t('pm.ledgerDesc')} back="/atc-payments/{sid}">
  {#snippet actions()}
    <RefreshButton onclick={() => list.load()} />
  {/snippet}
  <div class="stack">
    <Panel title={t('pm.balance')} flush>
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if !list.data}<Skeleton rows={2} />
      {:else if !balance.length}<Empty icon="card" title={t('pm.noLedger')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.currency')}</th><th>{t('pm.charged')}</th><th>{t('pm.refunded')}</th><th>{t('pm.disputed')}</th><th>{t('pm.net')}</th><th class="hide-m">{t('pm.entries')}</th></tr></thead>
          <tbody>{#each balance as b (b.currency)}<tr><td class="mono small">{b.currency.toUpperCase()}</td><td class="small nowrap">{fmt.money(b.charged, b.currency)}</td><td class="small nowrap">{fmt.money(b.refunded, b.currency)}</td><td class="small nowrap">{fmt.money(b.disputed ?? 0, b.currency)}</td><td class="nowrap">{fmt.money(b.net, b.currency)}</td><td class="hide-m small">{fmt.int(b.entries)}</td></tr>{/each}</tbody>
        </table></div>
      {/if}
    </Panel>
    <Panel title={t('pm.entries')} flush>
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if !list.data}<Skeleton rows={5} />
      {:else if !list.items.length}<Empty icon="card" title={t('pm.noLedger')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('pm.kind')}</th><th>{t('pm.amount')}</th><th>{t('pm.at')}</th><th class="hide-m">{t('pm.ref')}</th></tr></thead>
          <tbody>{#each list.items as l (l.seq)}
            <LinkRow href={`/atc-payments/${sid}/payments/${l.paymentId}`}>
              {#snippet primary()}{t(`pm.k.${l.kind}`)}<div class="xs faint mono">{l.paymentId}</div>{/snippet}
              <td class="nowrap {l.amount < 0 ? 'danger-text' : ''}">{fmt.money(l.amount, l.currency)}</td>
              <td class="small nowrap"><Time value={l.at} /></td>
              <td class="hide-m mono xs">{l.ref}</td>
            </LinkRow>{/each}</tbody>
        </table></div>
        <LoadMore {list} />
      {/if}
    </Panel>
  </div>
</Page>
