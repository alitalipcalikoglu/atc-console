<script>
  /** Shipped WAL segments of one source, newest first. Only sources with WAL shipping on answer; the others say so. */
  import { Paged } from '#lib/client/paged.svelte.js';
  import Panel from '#lib/components/Panel.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import Time from '#lib/components/Time.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string, sources: { id: string, kind: string }[] }} */
  let { sid, sources } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const candidates = $derived(sources.filter((s) => s.kind !== 'tree'));
  let source = $state('');
  /** WAL shipping is off for the chosen source (409 INVALID_STATE). */
  /** @param {string|null} c */
  const list = new Paged(
    () => `/services/${sid}/atc-backup/sources/${encodeURIComponent(source)}/wal?limit=50`,
    (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
  );
  const meta = $derived(/** @type {{ lastShippedAt: string|null, lastCheckedAt: string|null, lastError: string|null }|null} */ (list.data));
  /** WAL shipping is off for the chosen source (409 INVALID_STATE). */
  const off = $derived(/** @type {any} */ (list.error)?.code === 'INVALID_STATE');
  $effect(() => { if (source) { list.reset(); list.load(); } });
</script>

<Panel title={t('bk.wal')} flush>
  {#snippet aside()}
    <span class="pick"><FieldLabel for="wal-source" help={t('help.bk.walSource')}>{t('bk.source')}</FieldLabel>
      <select id="wal-source" class="select" bind:value={source}><option value="">–</option>{#each candidates as s (s.id)}<option value={s.id}>{s.id}</option>{/each}</select></span>
  {/snippet}
  {#if !source}<Empty icon="database" title={t('bk.walPick')} desc={t('bk.walPickDesc')} />
  {:else if list.error && !off}<ErrorBox error={list.error} onretry={() => list.load()} />
  {:else if list.loading && !list.items.length}<Skeleton rows={3} />
  {:else if off}<Empty icon="database" title={t('bk.walOff')} desc={t('bk.walOffDesc')} />
  {:else}
    {#if meta}<p class="small muted note">{meta.lastShippedAt ? t('bk.walLast') : t('bk.walNever')}{#if meta.lastShippedAt} <Time value={meta.lastShippedAt} />{/if}{#if meta.lastError}&nbsp;· <span class="danger-text">{meta.lastError}</span>{/if}</p>{/if}
    {#if !list.items.length}<Empty icon="database" title={t('bk.walEmpty')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>#</th><th>{t('bk.size')}</th><th class="hide-m">{t('bk.walFrames')}</th><th class="hide-m">SHA-256</th><th>{t('bk.walShipped')}</th></tr></thead>
        <tbody>{#each list.items as w (w.seq)}
          <tr>
            <td class="mono small">{w.seq}</td>
            <td class="small">{fmt.bytes(w.size)}</td>
            <td class="hide-m small">{fmt.int(w.frames)}</td>
            <td class="hide-m mono xs truncate sha" title={w.sha256}>{w.sha256}</td>
            <td class="small nowrap"><Time value={w.shippedAt} /></td>
          </tr>
        {/each}</tbody>
      </table></div>
      <LoadMore {list} />
    {/if}
  {/if}
</Panel>

<style>
  .pick { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
  .pick :global(label) { white-space: nowrap; }
  .pick :global(.label-line) { flex: none; }
  .pick :global(select) { min-width: 0; max-width: 100%; }
  .note { margin: 0; padding: 10px 16px 0; }
  .sha { max-width: 180px; display: block; }
</style>
