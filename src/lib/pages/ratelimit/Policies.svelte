<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import PolicyForm from './PolicyForm.svelte';
  import PolicyLimits from '#lib/components/PolicyLimits.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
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
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), stats.load(), summary.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-ratelimit`);
  const stats = new Resource(() => api.get(`${base}/stats`));
  /** @type {any[]} */ let policies = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const list = new Resource(async () => { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}/policies?limit=50`)); policies = r.items; cursor = r.nextCursor; return r; });
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}/policies?limit=50&cursor=${encodeURIComponent(cursor ?? '')}`)); policies = [...policies, ...r.items]; cursor = r.nextCursor; } catch (e) { toasts.error(e); } finally { more = false; }
  }
  // The would-be denials of dry-run policies are a metric of the service (since its start), not part of /v1/stats.
  const summary = new Resource(() => api.get(`/services/${sid}/status`));
  $effect(() => { list.load(); stats.load(); summary.load(); });
  const st = $derived(/** @type {any} */ (stats.data));
  const items = $derived(policies);
  const denyRate = $derived(st && st.last24h.allowed + st.last24h.denied > 0 ? Math.round((st.last24h.denied / (st.last24h.allowed + st.last24h.denied)) * 1000) / 10 : null);
  const dryRun = $derived(/** @type {Record<string, number>} */ (/** @type {any} */ (summary.data)?.summary?.dryRunByPolicy ?? {}));
  const dryRunTotal = $derived(Object.values(dryRun).reduce((a, n) => a + n, 0));
  const anyDryRun = $derived(items.some((p) => p.dryRun));
  let createOpen = $state(false);
  let creating = $state(false);
  /** @param {any} body */
  async function create(body) {
    creating = true;
    try { const r = /** @type {any} */ (await api.post(`${base}/policies`, body)); toasts.ok(t('rl.created', { name: r.policy.name })); createOpen = false; Navigation.follow(`/atc-ratelimit/${sid}/policies/${r.policy.name}`); }
    catch (e) { toasts.error(e); } finally { creating = false; }
  }
  const svc = $derived(services.get(sid));
</script>

<Page help={t('help.page.ratelimit')} docs={sid} title={svc?.label ?? t('rl.title')} desc={t('rl.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    {#if session.isAdmin}<button class="btn primary" onclick={() => { createOpen = true; }} aria-label={t('rl.create')} title={t('rl.create')}><Icon name="plus" size={16} /><span class="hide-m"> {t('rl.create')}</span></button>{/if}
    <button class="btn icon" onclick={refreshNow} disabled={service.inFlight} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <ServiceTabs type="atc-ratelimit" {sid} />
  <PollStats {sid} />
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin-bottom:20px">
    <Stat label={t('rl.policies')} value={fmt.int(st?.policies)} />
    <Stat label={t('rl.allowed24h')} value={fmt.int(st?.last24h?.allowed)} />
    <Stat label={t('rl.denied24h')} value={fmt.int(st?.last24h?.denied)} tone={st?.last24h?.denied ? 'warn' : ''} sub={denyRate === null ? undefined : t('rl.denyRate', { p: denyRate })} />
    <Stat label={t('rl.counters')} value={fmt.int(st?.counters)} sub={st ? fmt.bytes(st.dbBytes) : undefined} />
    {#if anyDryRun || dryRunTotal}<Stat label={t('rl.dryRunDenials')} value={fmt.int(dryRunTotal)} tone={dryRunTotal ? 'warn' : ''} sub={t('rl.dryRunDenialsSub')} />{/if}
    <Stat label={t('rl.backend')} value={st?.backend ?? '–'} sub={st?.backend ? t(`rl.backend.${st.backend}`) : undefined} tone={st?.backend === 'memory' ? 'warn' : ''} />
  </div>
  <p class="xs faint" style="margin:-12px 0 20px">{t('help.rl.backend')}</p>

  <Panel title={t('rl.policies')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if (list.loading || !list.loaded) && !items.length}<Skeleton rows={4} />
    {:else if !items.length}<Empty icon="gauge" title={t('rl.emptyTitle')} desc={t('rl.emptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('rl.name')}</th><th>{t('rl.rule')}</th><th class="hide-m">{t('rl.overrides')}</th><th class="hide-m">{t('rl.activeSubjects')}</th><th>{t('rl.allowed24h')}</th><th>{t('rl.denied24h')}</th></tr></thead>
        <tbody>
          {#each items as x (x.name)}
            <LinkRow href={`/atc-ratelimit/${sid}/policies/${x.name}`}>
              {#snippet primary()}<code>{x.name}</code>{#if x.description}<div class="xs faint truncate" style="max-width:280px">{x.description}</div>{/if}{/snippet}
              <td><span class="row wrap" style="gap:4px"><span class="badge plain">{t(`rl.algorithm.${x.algorithm}`)}</span><PolicyLimits rule={x} />{#if x.dryRun}<StatusBadge status="dry_run" />{/if}</span></td>
              <td class="hide-m">{fmt.int(x.overrides)}{#if x.blocks} <span class="xs faint">· {t('rl.blocksCount', { n: fmt.int(x.blocks) })}</span>{/if}</td>
              <td class="hide-m">{fmt.int(x.activeSubjects)}</td>
              <td>{fmt.int(x.last24h.allowed)}</td>
              <td class={x.last24h.denied ? 'warn-text' : ''}>{fmt.int(x.last24h.denied)}</td>
            </LinkRow>
          {/each}
        </tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={loadMore} />
    {/if}
  </Panel>
</Page>

<PolicyForm open={createOpen} busy={creating} onsubmit={create} onclose={() => { createOpen = false; }} />
