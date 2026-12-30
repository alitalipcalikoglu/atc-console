<script>
  /** The "load more" button of a {@link Paged} list; nothing when there is no further page. */
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ list: { cursor: string|null, more: boolean, loading: boolean, loadMore: () => Promise<void> } }} */
  let { list } = $props();
</script>

{#if list.cursor}
  <div class="more">
    <button class="btn" onclick={() => list.loadMore().catch((error) => toasts.error(error))} disabled={list.more || list.loading}>{list.more ? t('common.loading') : t('common.loadMore')}</button>
  </div>
{/if}

<style>
  .more { text-align: center; padding: 14px; }
</style>
