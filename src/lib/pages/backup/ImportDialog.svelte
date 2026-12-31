<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** Registers backup files that have no record: choose whether unsigned ones are taken, confirm, read what happened. */
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string, open: boolean, onclose: () => void, onimported: () => void }} */
  let { sid, open, onclose, onimported } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  let allowUnauthenticated = $state(false);
  let asking = $state(false);
  let busy = $state(false);
  /** @type {any|null} */ let result = $state(null);
  function close() { result = null; asking = false; allowUnauthenticated = false; onclose(); }
  async function run() {
    busy = true;
    try { result = await api.post(`/services/${sid}/atc-backup/import`, { allowUnauthenticated }); onimported(); }
    catch (e) { failure.show(e); } finally { busy = false; asking = false; }
  }
</script>

<Dialog {failure} help={t('help.dialog.bkImport')} {open} title={t('bk.import')} onclose={close}>
  <div class="stack">
    {#if !result}
      <p class="small muted no-margin">{t('bk.importDesc')}</p>
      <CheckField id="im-unsigned" bind:checked={allowUnauthenticated} help={t('help.backup.allowUnauthenticated')}>{t('bk.allowUnauthenticated')}</CheckField>
      {#if allowUnauthenticated}<Notice tone="danger" icon="alert">{t('bk.unauthenticatedWarning')}</Notice>{/if}
    {:else}
      <div class="grid stats">
        <Stat label={t('bk.imFiles')} value={fmt.int(result.files)} />
        <Stat label={t('bk.imRegistered')} value={fmt.int(result.registered)} />
        <Stat label={t('bk.imImported')} value={fmt.int(result.imported)} />
        <Stat label={t('bk.imUnauthenticated')} value={fmt.int(result.unauthenticated)} tone={result.unauthenticated ? 'warn' : ''} />
        <Stat label={t('bk.imSkipped')} value={fmt.int(result.skipped)} tone={result.skipped ? 'warn' : ''} />
      </div>
      {#if result.interrupted}<Notice tone="warn">{t('bk.imInterrupted')}</Notice>{/if}
      {#if result.importedIds.length}
        <h3 class="subhead">{t('bk.imImportedIds')}</h3>
        <ul class="plain mono small">{#each result.importedIds as id (id)}<li><a href="/atc-backup/{encodeURIComponent(sid)}/backups/{id}">{id}</a></li>{/each}</ul>
        {#if result.imported > result.importedIds.length}<p class="xs faint">{t('bk.recCut', { n: result.importedIds.length })}</p>{/if}
      {/if}
      {#if result.skippedFiles.length}
        <h3 class="subhead">{t('bk.imSkippedFiles')}</h3>
        <ul class="plain small">{#each result.skippedFiles as f, i (i)}<li><span class="mono">{f.source}/{f.file}</span><div class="faint">{f.reason}</div></li>{/each}</ul>
        {#if result.skipped > result.skippedFiles.length}<p class="xs faint">{t('bk.recCut', { n: result.skippedFiles.length })}</p>{/if}
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn" onclick={close} disabled={busy}>{t('common.close')}</button>
    {#if !result}<button class="btn primary" onclick={() => { asking = true; }} disabled={busy}>{t('bk.importRun')}</button>{/if}
  {/snippet}
</Dialog>
<Confirm {failure} open={asking} title={t('bk.import')} message={t(allowUnauthenticated ? 'bk.importUnsignedConfirm' : 'bk.importConfirm')} danger={allowUnauthenticated} irreversible={false} confirmLabel={t('bk.importRun')} {busy} onconfirm={run} oncancel={() => { asking = false; }} />

<style>
  .stats { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); }
  .plain { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
  .plain li { min-width: 0; overflow-wrap: anywhere; }
</style>
