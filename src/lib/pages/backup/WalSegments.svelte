<script>
  /** Shipped WAL segments of one source, newest first. Only sources with WAL shipping on answer; the others say so. */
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
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  /** @type {{ lastShippedAt: string|null, lastCheckedAt: string|null, lastError: string|null }|null} */ let meta = $state(null);
  let loading = $state(false);
  let more = $state(false);
  /** WAL shipping is off for the chosen source (409 INVALID_STATE). */
  let off = $state(false);
  /** @type {unknown} */ let error = $state(null);
  /** @param {string|null} c */
  async function load(c = null) {
    if (!source) return;
    if (c) more = true; else { loading = true; off = false; }
    try {
      const q = new URLSearchParams({ limit: '50', ...(c ? { cursor: c } : {}) });
      const r = /** @type {any} */ (await api.get(`/services/${sid}/atc-backup/sources/${encodeURIComponent(source)}/wal?${q}`));
      items = c ? [...items, ...r.items] : r.items; cursor = r.nextCursor; meta = { lastShippedAt: r.lastShippedAt, lastCheckedAt: r.lastCheckedAt, lastError: r.lastError }; error = null;
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'INVALID_STATE') { off = true; items = []; cursor = null; meta = null; error = null; } else error = e;
    } finally { loading = false; more = false; }
  }
  $effect(() => { source; items = []; cursor = null; meta = null; error = null; load(null); });
</script>

<Panel title={t('bk.wal')} flush>
  {#snippet aside()}
    <span class="pick"><FieldLabel for="wal-source" help={t('help.bk.walSource')}>{t('bk.source')}</FieldLabel>
      <select id="wal-source" class="select" bind:value={source}><option value="">–</option>{#each candidates as s (s.id)}<option value={s.id}>{s.id}</option>{/each}</select></span>
  {/snippet}
  {#if !source}<Empty icon="database" title={t('bk.walPick')} desc={t('bk.walPickDesc')} />
  {:else if error}<ErrorBox error={error} onretry={() => load(null)} />
  {:else if loading && !items.length}<Skeleton rows={3} />
  {:else if off}<Empty icon="database" title={t('bk.walOff')} desc={t('bk.walOffDesc')} />
  {:else}
    {#if meta}<p class="small muted note">{meta.lastShippedAt ? t('bk.walLast') : t('bk.walNever')}{#if meta.lastShippedAt} <Time value={meta.lastShippedAt} />{/if}{#if meta.lastError}&nbsp;· <span class="danger-text">{meta.lastError}</span>{/if}</p>{/if}
    {#if !items.length}<Empty icon="database" title={t('bk.walEmpty')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>#</th><th>{t('bk.size')}</th><th class="hide-m">{t('bk.walFrames')}</th><th class="hide-m">SHA-256</th><th>{t('bk.walShipped')}</th></tr></thead>
        <tbody>{#each items as w (w.seq)}
          <tr>
            <td class="mono small">{w.seq}</td>
            <td class="small">{fmt.bytes(w.size)}</td>
            <td class="hide-m small">{fmt.int(w.frames)}</td>
            <td class="hide-m mono xs truncate sha" title={w.sha256}>{w.sha256}</td>
            <td class="small nowrap"><Time value={w.shippedAt} /></td>
          </tr>
        {/each}</tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={() => load(cursor)} />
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
