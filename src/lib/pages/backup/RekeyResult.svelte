<script>
  /** The answer of "Re-encrypt": how many backups moved to the active key, how many already were, and which failed. */
  import Dialog from '#lib/components/Dialog.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ result: any|null, onclose: () => void }} */
  let { result, onclose } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
</script>

<Dialog help={t('help.dialog.bkRekey')} open={result !== null} title={t('bk.rekeyResult')} {onclose}>
  {#if result}
    <p class="small no-margin">{t('bk.rekeyActive', { key: result.keyId })}</p>
    <div class="grid stats">
      <Stat label={t('bk.rekeyDone')} value={fmt.int(result.reencrypted)} tone={result.reencrypted ? 'ok' : ''} />
      <Stat label={t('bk.rekeySkipped')} value={fmt.int(result.skipped)} />
      <Stat label={t('bk.rekeyFailed')} value={fmt.int(result.failed.length)} tone={result.failed.length ? 'danger' : ''} />
    </div>
    {#if result.interrupted}<Notice tone="warn" icon="alert">{t('bk.rekeyInterrupted')}</Notice>{/if}
    {#if result.failed.length}
      <h3 class="subhead">{t('bk.rekeyFailed')}</h3>
      <ul class="plain small">{#each result.failed as f (f.id)}<li><span class="mono">{f.id}</span> <span class="danger-text">{f.error}</span></li>{/each}</ul>
    {/if}
  {/if}
  {#snippet footer()}<button class="btn primary" onclick={onclose}>{t('common.close')}</button>{/snippet}
</Dialog>

<style>
  .no-margin { margin: 0 0 10px; }
  .stats { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); margin-bottom: 14px; }
  .plain { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 4px; }
  .plain li { min-width: 0; overflow-wrap: anywhere; }
</style>
