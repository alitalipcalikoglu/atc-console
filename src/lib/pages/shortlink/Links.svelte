<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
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
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import LinkForm from './LinkForm.svelte';
  import BatchForm from './BatchForm.svelte';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { goto } from '$app/navigation';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), summary.load(), overview.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  const DAYS = 7;
  const STATUSES = ['', 'active', 'disabled', 'expired', 'exhausted'];
  let status = $state(route.url.searchParams.get('status') ?? '');
  let q = $state(route.url.searchParams.get('q') ?? '');
  let tag = $state(route.url.searchParams.get('tag') ?? '');
  let domain = $state(route.url.searchParams.get('domain') ?? '');
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const qs = (/** @type {string|null} */ c) => { const p = new URLSearchParams({ limit: '50' }); if (status) p.set('status', status); if (q.trim()) p.set('q', q.trim()); if (tag.trim()) p.set('tag', tag.trim().toLowerCase()); if (domain) p.set('domain', domain); if (c) p.set('cursor', c); return p.toString(); };
  const summary = new Resource(() => api.get(`/services/${sid}/status`));
  const overview = new Resource(() => api.get(`/services/${sid}/atc-shortlink/stats?days=${DAYS}`));
  const list = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-shortlink/links?${qs(null)}`));
    items = r.items; cursor = r.nextCursor; return r;
  });
  const timer = new FilterTimer();
  $effect(() => { status; q; tag; domain; timer.schedule(() => { Navigation.replaceQuery(route.url, { status, q, tag, domain }); list.load(); }); return () => timer.cancel(); });
  $effect(() => { summary.load(); overview.load(); });
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`/services/${sid}/atc-shortlink/links?${qs(cursor)}`)); items = [...items, ...r.items]; cursor = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { more = false; }
  }
  let createOpen = $state(false);
  let batchOpen = $state(false);
  let busy = $state(false);
  /** @param {{ links: object[] }} body */
  async function createBatch(body) {
    busy = true;
    try { const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-shortlink/links/batch`, body)); toasts.ok(t('sl.batchDone', { created: r.created, failed: r.failed })); await list.load(); return r; }
    catch (e) { toasts.error(e); return null; } finally { busy = false; }
  }
  /** @param {any} body */
  async function create(body) {
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-shortlink/links`, body));
      // With dedupe the service may hand back the link that already points at this URL instead of making a new one.
      toasts.ok(t(r.deduplicated ? 'sl.deduplicated' : 'sl.created', { code: r.link.code }));
      createOpen = false; goto(`/atc-shortlink/${sid}/links/${r.link.code}`);
    }
    catch (e) { toasts.error(e); } finally { busy = false; }
  }
  const svc = $derived(services.get(sid));
  const m = $derived(summary.data?.summary);
  const o = $derived(/** @type {any} */ (overview.data));
  /** Hosts that serve links, from the stats window; the filter also keeps a host the URL asked for. */
  const domains = $derived([...new Set([...(o?.byDomain ?? []).map((/** @type {any} */ d) => d.domain), ...(domain ? [domain] : [])])]);
  /** @param {string} u */
  const host = (u) => { try { return new URL(u).hostname; } catch { return u; } };
</script>

<Page help={t('help.page.shortlink')} docs={sid} title={svc?.label ?? t('sl.title')} desc={t('sl.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    {#if session.isAdmin}<button class="btn" onclick={() => { batchOpen = true; }} aria-label={t('sl.batch')} title={t('sl.batch')}><Icon name="list" size={16} /><span class="hide-m"> {t('sl.batch')}</span></button>{/if}
    {#if session.isAdmin}<button class="btn primary" onclick={() => { createOpen = true; }} aria-label={t('sl.create')} title={t('sl.create')}><Icon name="plus" size={16} /><span class="hide-m"> {t('sl.create')}</span></button>{/if}
    <button class="btn icon" onclick={refreshNow} disabled={service.inFlight} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <ServiceTabs type="atc-shortlink" {sid} />
  <PollStats {sid} />
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:20px">
    <Stat label={t('sl.activeLinks')} value={fmt.int(m?.activeLinks)} sub={m?.inactiveLinks != null ? `${t('sl.inactiveLinks')}: ${fmt.int(m.inactiveLinks)}` : undefined} />
    <Stat label={t('sl.clicks')} value={fmt.int(m?.clicks)} sub={m?.clicksLastHour != null ? `${t('sl.clicksLastHour')}: ${fmt.int(m.clicksLastHour)}` : undefined} />
    <Stat label={t('sl.clicksWindow', { d: DAYS })} value={fmt.int(o?.clicksInWindow)} />
    {#if m?.uptimeSec != null}<Stat label={t('overview.uptime')} value={fmt.duration(m.uptimeSec)} />{/if}
  </div>

  {#if o?.topLinks?.length}
    <div class="card" style="margin-bottom:20px"><div class="card-body">
      <h3 class="subhead">{t('sl.topLinks')} · {t('sl.clicksWindow', { d: DAYS })}</h3>
      <RankedList items={o.topLinks.map((/** @type {any} */ l) => ({ id: l.code, label: l.code, mono: true, sub: host(l.url), value: fmt.int(l.clicks), href: `/atc-shortlink/${sid}/links/${l.code}` }))} />
    </div></div>
  {/if}

  {#if o?.byDomain?.length > 1}
    <Panel title={t('sl.byDomain')}>
      {#snippet aside()}<span class="xs faint">{t('sl.clicksWindow', { d: DAYS })}</span>{/snippet}
      <RankedList items={o.byDomain.map((/** @type {any} */ d) => ({ id: d.domain, label: d.domain, mono: true, sub: t('sl.linksCount', { n: fmt.int(d.links) }), value: fmt.int(d.clicks), active: domain === d.domain, onclick: () => { domain = domain === d.domain ? '' : d.domain; } }))} />
    </Panel>
  {/if}

  <Panel title={t('sl.links')} flush>
    {#snippet aside()}
      <div class="seg">{#each STATUSES as s (s)}<button aria-pressed={status === s} onclick={() => { status = s; }}>{s ? t(`sl.${s}`) : t('common.all')}</button>{/each}</div>
      <input id="sl-search" class="input" style="width:min(240px,100%)" type="search" placeholder={t('sl.search')} bind:value={q} /><HelpTip text={t('help.sl.search')} for="sl-search" />
      {#if domains.length}<select id="sl-domain" class="select" style="width:min(200px,100%)" bind:value={domain} aria-label={t('sl.domain')}><option value="">{t('sl.allDomains')}</option>{#each domains as d (d)}<option value={d}>{d}</option>{/each}</select><HelpTip text={t('help.sl.domainFilter')} for="sl-domain" />{/if}
      <input id="sl-tag" class="input" style="width:min(140px,100%)" type="search" placeholder={t('sl.tag')} bind:value={tag} /><HelpTip text={t('help.sl.tagFilter')} for="sl-tag" />
    {/snippet}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if list.loading && !items.length}<Skeleton rows={6} />
      {:else if !items.length}<Empty icon="link" title={t('sl.emptyTitle')} desc={t('sl.emptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('sl.slug')}</th><th>{t('sl.url')}</th><th>{t('sl.status')}</th><th class="num">{t('sl.clicks')}</th><th class="hide-m">{t('sl.tags')}</th><th class="hide-m">{t('sl.lastClick')}</th><th class="hide-m">{t('common.created')}</th></tr></thead>
          <tbody>
            {#each items as l (l.code)}
              <LinkRow href={`/atc-shortlink/${sid}/links/${l.code}`}>
                {#snippet primary()}<code>{l.code}</code>{/snippet}
                {#snippet aside()}<CopyButton text={l.shortUrl} />{/snippet}
                <td class="truncate small" style="max-width:260px" title={l.url}>{l.url.replace(/^https?:\/\//, '')}</td>
                <td><StatusBadge status={l.status} label={t(`sl.${l.status}`)} /></td>
                <td class="num">{fmt.int(l.clicks)}{#if l.maxClicks != null}<span class="faint xs"> / {fmt.int(l.maxClicks)}</span>{/if}</td>
                <td class="hide-m"><span class="row wrap" style="gap:4px">{#each l.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}</span></td>
                <td class="hide-m small">{#if l.lastClickAt}<Time value={l.lastClickAt} />{:else}<span class="faint">{t('sl.never')}</span>{/if}</td>
                <td class="hide-m small"><Time value={l.createdAt} /></td>
              </LinkRow>
            {/each}
          </tbody>
        </table></div>
        <LoadMore {cursor} busy={more} onmore={loadMore} />
      {/if}
  </Panel>
</Page>

<LinkForm {sid} open={createOpen} title={t('sl.create')} submitLabel={t('sl.create')} {busy} onsubmit={create} onclose={() => { createOpen = false; }} />
<BatchForm open={batchOpen} {sid} {busy} onsubmit={createBatch} onclose={() => { batchOpen = false; }} />
