<script>
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import ConsoleDatabase from './ConsoleDatabase.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';

  /** @typedef {{ id: string, type: string, label: string, url: string, ok: boolean, data?: Record<string, unknown>, error?: string }} AboutItem */
  /** @type {{ reload: () => void }|undefined} */
  let database = $state();
  const list = new Resource(() => /** @type {Promise<{ items: AboutItem[] }>} */ (api.get('/services/about')));
  $effect(() => { list.load(); });
  const items = $derived(/** @type {{ items: AboutItem[] }|null} */ (list.data)?.items ?? []);

  /** Every /v1/info field is optional from the console's point of view: an older service may not
   * have adopted the contract yet, or may be missing a field a newer contract added later — show
   * "–" rather than breaking the row. @param {unknown} v */
  const cell = (v) => (v === undefined || v === null || v === '' ? '–' : v);
</script>

<Page help={t('help.page.about')} title={t('about.title')} desc={t('about.desc')}>
  {#snippet actions()}<RefreshButton onclick={() => { list.load(); database?.reload(); }} disabled={list.loading} />{/snippet}
  <Panel title={t('about.title')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.loaded}<Skeleton rows={4} />
    {:else if !items.length}<Empty icon="inbox" title={t('overview.emptyTitle')} desc={t('overview.emptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr>
          <th>{t('about.service')}</th><th>{t('about.version')}</th><th class="hide-m">{t('about.apiVersion')}</th>
          <th class="hide-m">{t('about.capabilities')}</th><th class="hide-m">{t('about.schemaVersion')}</th>
          <th class="hide-m">{t('about.serviceCore')}</th><th>{t('common.status')}</th>
        </tr></thead>
        <tbody>{#each items as it (it.id)}
          <tr>
            <td><a href="/{it.type}/{it.id}">{it.label ?? it.id}</a><div class="xs faint truncate">{it.type}</div></td>
            <td class="mono small">{cell(it.data?.version)}</td>
            <td class="hide-m mono small">{cell(it.data?.apiVersion)}</td>
            <td class="hide-m small">{#if Array.isArray(it.data?.capabilities) && it.data.capabilities.length}{it.data.capabilities.join(', ')}{:else}–{/if}</td>
            <td class="hide-m mono small">{cell(it.data?.schemaVersion)}</td>
            <td class="hide-m mono small">{cell(it.data?.serviceCore)}</td>
            <td>
              {#if it.ok}<span class="badge ok">{t('about.ok')}</span>
              {:else}<span class="badge danger" title={it.error}>{t('about.unavailable')}</span>{/if}
            </td>
          </tr>
        {/each}</tbody>
      </table></div>
    {/if}
  </Panel>
  <div style="height:20px"></div>
  <ConsoleDatabase bind:this={database} />
</Page>
