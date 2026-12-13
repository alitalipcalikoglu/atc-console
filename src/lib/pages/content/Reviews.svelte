<script>
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** Review items across namespaces: filter by assignee, state and namespace; a row opens the review to assign it. */
  import { untrack } from 'svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import ReviewAssign from './ReviewAssign.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { services } from '#lib/client/services.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const base = $derived(`/services/${sid}/atc-content`);
  const svc = $derived(services.get(sid));
  let assignee = $state(route.url.searchParams.get('assignee') ?? '');
  let state = $state(route.url.searchParams.get('state') ?? '');
  let namespace = $state(route.url.searchParams.get('namespace') ?? '');
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const qs = (/** @type {string|null} */ c) => {
    const p = new URLSearchParams({ limit: '50' });
    if (assignee.trim()) p.set('assignee', assignee.trim());
    if (state) p.set('state', state);
    if (namespace) p.set('namespace', namespace);
    if (c) p.set('cursor', c);
    return p.toString();
  };
  const list = new Resource(async () => {
    const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}/reviews?${qs(null)}`));
    items = r.items; cursor = r.nextCursor; return r;
  });
  const namespaces = new Resource(() => api.get(`${base}/namespaces?limit=500`));
  const nsList = $derived(/** @type {any[]} */ (/** @type {any} */ (namespaces.data)?.items ?? []));
  $effect(() => { namespaces.load(); });
  const timer = new FilterTimer();
  $effect(() => { assignee; state; namespace; timer.schedule(() => { Navigation.replaceQuery(route.url, { assignee: assignee.trim(), state, namespace }); untrack(() => list.load()); }); return () => timer.cancel(); });
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}/reviews?${qs(cursor)}`)); items = [...items, ...r.items]; cursor = r.nextCursor; }
    catch (e) { toasts.error(e); } finally { more = false; }
  }
  /** @type {any} */ let picked = $state(null);
  let busy = $state(false);
  /** @param {string|null} next */
  async function assign(next) {
    busy = true;
    try {
      const r = /** @type {any} */ (await api.patch(`${base}/namespaces/${encodeURIComponent(picked.namespace)}/reviews/${encodeURIComponent(picked.id)}`, { assignee: next }));
      toasts.ok(t(next ? 'ct.assigned' : 'ct.unassigned', { l: picked.locale, a: next ?? '' }));
      items = items.map((i) => (i.namespace === picked.namespace && i.id === picked.id ? r.review : i)); picked = null;
    } catch (e) { toasts.error(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.contentReviews')} docs={sid} title={t('ct.reviews')} desc={svc?.label} back="/atc-content/{sid}">
  {#snippet actions()}
    <button class="btn icon" onclick={() => list.load()} disabled={list.loading} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <Panel title={t('ct.reviewItems')} flush>
    {#snippet aside()}
      <input id="rv-f-assignee" class="input rv-assignee" type="search" bind:value={assignee} maxlength="64" placeholder={t('ct.assignee')} aria-label={t('ct.assignee')} /><HelpTip text={t('help.ct.assigneeFilter')} for="rv-f-assignee" />
      <select id="rv-f-state" class="select auto" bind:value={state} aria-label={t('common.status')}><option value="">{t('ct.rvAny')}</option>{#each ['pending', 'approved', 'rejected'] as s (s)}<option value={s}>{t(`status.${s}`)}</option>{/each}</select><HelpTip text={t('help.ct.stateFilter')} for="rv-f-state" />
      <select id="rv-f-ns" class="select auto" bind:value={namespace} aria-label={t('ct.namespace')}><option value="">{t('ct.allNamespaces')}</option>{#each nsList as n (n.name)}<option value={n.name}>{n.name}</option>{/each}</select><HelpTip text={t('help.ct.namespaceFilter')} for="rv-f-ns" />
    {/snippet}
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if list.loading && !items.length}<Skeleton rows={6} />
    {:else if !items.length}<Empty icon="check" title={t('ct.noReviews')} desc={t('ct.noReviewsDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('ct.key')}</th><th>{t('ct.locale')}</th><th>{t('common.status')}</th><th>{t('ct.assignee')}</th><th class="hide-m">{t('ct.namespace')}</th><th class="hide-m">{t('common.updated')}</th></tr></thead>
        <tbody>
          {#each items as r (r.namespace + '/' + r.id)}
            <LinkRow onopen={() => { picked = r; }}>
              {#snippet primary()}<code>{r.key}</code>{/snippet}
              <td><code>{r.locale}</code></td>
              <td><span class="row wrap" style="gap:4px"><StatusBadge status={r.state} />{#if r.origin === 'mt'}<StatusBadge status="mt" />{/if}</span></td>
              <td class="small">{#if r.assignee}<span class="mono">{r.assignee}</span>{:else}<span class="faint">–</span>{/if}</td>
              <td class="hide-m"><code class="xs">{r.namespace}</code></td>
              <td class="hide-m small"><Time value={r.updatedAt} /></td>
            </LinkRow>
          {/each}
        </tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={loadMore} />
    {/if}
  </Panel>
</Page>

<ReviewAssign open={picked !== null} {sid} item={picked} admin={session.isAdmin} {busy} onsubmit={assign} onclose={() => { picked = null; }} />

<style>
  .select.auto { width: auto; }
  .rv-assignee { width: 160px; }
  @media (max-width: 600px) { .rv-assignee { width: 100%; } }
</style>
