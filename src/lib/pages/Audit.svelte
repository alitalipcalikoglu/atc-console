<script>
  import { Paged } from '#lib/client/paged.svelte.js';
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import { api } from '#lib/client/api.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t } from '#lib/client/i18n.svelte.js';
  let action = $state(route.url.searchParams.get('action') ?? '');
  const url = () => `/audit?limit=50${action ? `&action=${encodeURIComponent(action)}` : ''}`;
  const list = new Paged(url, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const timer = new FilterTimer(250);
  $effect(() => { action; timer.schedule(() => { Navigation.replaceQuery(route.url, { action }); list.load(); }); return () => timer.cancel(); });
  const QUICK = ['', 'login', 'admin.', 'atc-notify.', 'atc-auth.', 'atc-media.'];
</script>

<Page help={t('help.page.consoleLog')} title={t('audit.title')} desc={t('audit.desc')}>
  {#snippet actions()}<button class="btn icon" onclick={() => list.load()} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>{/snippet}
  <Panel flush>
    {#snippet head()}
      <div class="seg">{#each QUICK as q (q)}<button aria-pressed={action === q} onclick={() => { action = q; }}>{#if q}<span class="mono">{q}</span>{:else}{t('common.all')}{/if}</button>{/each}</div>
      <span class="row tight" style="flex:1 1 200px;max-width:300px"><input id="audit-filter" class="input" type="search" placeholder={t('audit.filter')} bind:value={action} /><HelpTip text={t('help.consoleLog.filter')} for="audit-filter" /></span>
    {/snippet}
      {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
      {:else if list.loading && !list.items.length}<Skeleton rows={8} />
      {:else if !list.items.length}<Empty icon="list" title={t('audit.emptyTitle')} desc={t('audit.emptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('common.at')}</th><th class="hide-m">{t('audit.actor')}</th><th>{t('audit.action')}</th><th>{t('audit.target')}</th><th class="hide-m">{t('common.details')}</th><th class="hide-m">{t('common.ip')}</th></tr></thead>
          <tbody>{#each list.items as e (e.seq)}<tr>
            <td style="white-space:nowrap"><Time value={e.at} /></td><td class="small hide-m">{e.adminUsername ?? '–'}</td>
            <td><code class="nowrap {/failed|delete|revoke|disable/.test(e.action) ? 'danger-text' : ''}">{e.action}</code></td>
            <td class="mono small truncate" style="max-width:220px">{e.target ?? ''}</td>
            <td class="small muted mono truncate hide-m" style="max-width:320px" title={e.meta ? JSON.stringify(e.meta) : ''}>{e.meta ? JSON.stringify(e.meta) : ''}</td>
            <td class="mono small hide-m">{e.ip ?? '–'}</td>
          </tr>{/each}</tbody>
        </table></div>
        <LoadMore {list} />
      {/if}
  </Panel>
</Page>
