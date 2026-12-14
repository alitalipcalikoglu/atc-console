<script>
  /** The answer of "Reconcile": what was compared, what was queued again and which media files no backup names. Nothing is deleted. */
  import Dialog from '#lib/components/Dialog.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string, result: any|null, onclose: () => void }} */
  let { sid, result, onclose } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
</script>

<Dialog help={t('help.dialog.bkReconcile')} open={result !== null} title={t('bk.reconcileResult')} {onclose}>
  {#if result}
    <div class="grid stats">
      <Stat label={t('bk.recChecked')} value={fmt.int(result.checked)} />
      <Stat label={t('bk.recMedia')} value={fmt.int(result.mediaFiles)} />
      <Stat label={t('bk.recStored')} value={fmt.int(result.stored)} />
      <Stat label={t('bk.recRequeued')} value={fmt.int(result.requeued)} tone={result.requeued ? 'warn' : ''} />
      <Stat label={t('bk.recOrphans')} value={fmt.int(result.orphans)} tone={result.orphans ? 'warn' : ''} />
    </div>
    {#if result.requeuedIds.length}
      <h3 class="subhead">{t('bk.recRequeuedIds')}</h3>
      <ul class="plain mono small">{#each result.requeuedIds as id (id)}<li><a href="/atc-backup/{encodeURIComponent(sid)}/backups/{id}">{id}</a></li>{/each}</ul>
      {#if result.requeued > result.requeuedIds.length}<p class="xs faint">{t('bk.recCut', { n: result.requeuedIds.length })}</p>{/if}
    {/if}
    {#if result.orphanFiles.length}
      <h3 class="subhead">{t('bk.recOrphanFiles')}</h3>
      <ul class="plain small">{#each result.orphanFiles as f (f.id)}<li><span class="mono">{f.name}</span> <span class="faint">· {fmt.bytes(f.size)} · {f.id}</span></li>{/each}</ul>
      {#if result.orphans > result.orphanFiles.length}<p class="xs faint">{t('bk.recCut', { n: result.orphanFiles.length })}</p>{/if}
    {/if}
    <p class="small muted">{t('bk.recNote')}</p>
  {/if}
  {#snippet footer()}<button class="btn primary" onclick={onclose}>{t('common.close')}</button>{/snippet}
</Dialog>

<style>
  .stats { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); margin-bottom: 14px; }
  .plain { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 4px; }
  .plain li { min-width: 0; overflow-wrap: anywhere; }
</style>
