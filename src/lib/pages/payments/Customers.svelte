<script>
  /** Saved customers of the payments service: list by e-mail, open one to see and detach its saved methods. */
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import { untrack } from 'svelte';
  import { page as route } from '$app/state';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const base = $derived(`/services/${sid}/atc-payments/customers`);
  let email = $state(route.url.searchParams.get('email') ?? '');
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const query = (/** @type {string|null} */ c) => `${base}?limit=50${email.trim() ? `&email=${encodeURIComponent(email.trim())}` : ''}${c ? `&cursor=${encodeURIComponent(c)}` : ''}`;
  const list = new Resource(async () => { const r = /** @type {any} */ (await api.get(query(null))); items = r.items; cursor = r.nextCursor; return r; });
  const timer = new FilterTimer();
  $effect(() => { email; untrack(() => timer.schedule(() => { Navigation.replaceQuery(route.url, { email: email.trim() || null }); list.load(); })); return () => timer.cancel(); });
  async function loadMore() {
    more = true;
    try { const r = /** @type {any} */ (await api.get(query(cursor))); items = [...items, ...r.items]; cursor = r.nextCursor; } catch (e) { toasts.error(e); } finally { more = false; }
  }
</script>

<Page help={t('help.page.paymentsCustomers')} docs={sid} title={t('pm.customers')} desc={t('pm.customersDesc')} back="/atc-payments/{sid}">
  {#snippet actions()}
    <button class="btn icon" onclick={() => list.load()} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <Panel title={t('pm.customers')} flush>
    {#snippet aside()}<div class="row"><input id="cst-email" class="input search" type="search" bind:value={email} placeholder={t('pm.customerSearch')} aria-label={t('pm.customerSearch')} maxlength="254" /><HelpTip text={t('help.pm.customerSearch')} for="cst-email" /></div>{/snippet}
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.data}<Skeleton rows={5} />
    {:else if !items.length}<Empty icon="users" title={t('pm.noCustomers')} desc={t('pm.noCustomersDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('pm.customer')}</th><th class="hide-m">{t('common.name')}</th><th class="hide-m">Stripe</th><th>{t('pm.created')}</th></tr></thead>
        <tbody>{#each items as c (c.id)}
          <LinkRow href={`/atc-payments/${sid}/customers/${c.id}`}>
            {#snippet primary()}{c.email ?? '–'}<div class="xs faint mono">{c.id}</div>{/snippet}
            <td class="hide-m small">{c.name ?? '–'}</td>
            <td class="hide-m mono xs">{c.provider.id}</td>
            <td class="small nowrap"><Time value={c.createdAt} /></td>
          </LinkRow>{/each}</tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={loadMore} />
    {/if}
  </Panel>
</Page>

<style>
  .search { max-width: 260px; }
</style>
