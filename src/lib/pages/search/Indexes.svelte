<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import IndexForm from './IndexForm.svelte';
  import ContentSync from './ContentSync.svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), stats.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-search`);
  const stats = new Resource(() => api.get(`${base}/stats`));
  const list = new Resource(() => api.get(`${base}/indexes`));
  $effect(() => { list.load(); stats.load(); });
  const st = $derived(/** @type {any} */ (stats.data));
  const items = $derived(/** @type {any[]} */ (list.data?.items ?? []));
  let createOpen = $state(false);
  let syncOpen = $state(false);
  let creating = $state(false);
  /** @param {any} body */
  async function create(body) {
    creating = true;
    try { const r = /** @type {any} */ (await api.post(`${base}/indexes`, body)); toasts.ok(t('se.created', { name: r.index.name })); createOpen = false; Navigation.follow(`/atc-search/${sid}/indexes/${r.index.name}`); }
    catch (e) { failure.show(e); } finally { creating = false; }
  }
  const svc = $derived(services.get(sid));
</script>

<Page help={t('help.page.search')} docs={sid} title={svc?.label ?? t('se.title')} desc={t('se.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    {#if session.isAdmin}<button class="btn" onclick={() => { syncOpen = true; }} aria-label={t('se.contentSync')} title={t('se.contentSync')}><Icon name="undo" size={16} /><span class="hide-m"> {t('se.contentSync')}</span></button>{/if}
    {#if session.isAdmin}<button class="btn primary" onclick={() => { createOpen = true; }} aria-label={t('se.create')} title={t('se.create')}><Icon name="plus" size={16} /><span class="hide-m"> {t('se.create')}</span></button>{/if}
    <RefreshButton onclick={refreshNow} disabled={service.inFlight} />
  {/snippet}
  <ServiceTabs type="atc-search" {sid} />
  <PollStats {sid} />
  <div class="grid stat-grid roomy">
    <Stat label={t('se.indexes')} value={fmt.int(st?.indexes)} />
    <Stat label={t('se.documents')} value={fmt.int(st?.documents)} />
    <Stat label={t('se.searches')} value={fmt.int(st?.searchesSinceStart)} />
    <Stat label={t('se.dbSize')} value={st ? fmt.bytes(st.dbBytes) : '–'} />
  </div>

  <Panel title={t('se.indexes')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if (list.loading || !list.loaded) && !items.length}<Skeleton rows={4} />
    {:else if !items.length}<Empty icon="search" title={t('se.emptyTitle')} desc={t('se.emptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('se.name')}</th><th>{t('se.documents')}</th><th class="hide-m">{t('se.facetKeys')}</th><th>{t('se.lastIndexed')}</th><th class="hide-m">{t('se.searches')}</th></tr></thead>
        <tbody>
          {#each items as x (x.name)}
            <LinkRow href={`/atc-search/${sid}/indexes/${x.name}`}>
              {#snippet primary()}<code>{x.name}</code>{#if x.description}<div class="xs faint truncate cap-2xl">{x.description}</div>{/if}{/snippet}
              <td>{fmt.int(x.documents)}</td>
              <td class="hide-m"><span class="row wrap tighter">{#each x.facets as f (f)}<span class="badge plain mono">{f}</span>{/each}</span></td>
              <td class="nowrap">{#if x.lastIndexedAt}<Time value={x.lastIndexedAt} />{:else}<span class="faint">{t('se.never')}</span>{/if}</td>
              <td class="hide-m">{fmt.int(x.searchesSinceStart)}</td>
            </LinkRow>
          {/each}
        </tbody>
      </table></div>
    {/if}
  </Panel>
</Page>

<ContentSync {sid} open={syncOpen} onclose={() => { syncOpen = false; }} onsynced={refreshNow} />
<IndexForm {failure} open={createOpen} busy={creating} onsubmit={create} onclose={() => { createOpen = false; }} />
