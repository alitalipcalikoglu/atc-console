<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** Mirrors a content namespace into its search index: ask for the namespace, confirm, show what changed. */
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string, open: boolean, onclose: () => void, onsynced: () => void }} */
  let { sid, open, onclose, onsynced } = $props();
  const failure = new DialogError();
  const NAMESPACE_RE = /^[a-z0-9]+([.\-_][a-z0-9]+)*$/;
  let namespace = $state('');
  let asking = $state(false);
  let busy = $state(false);
  /** @type {{ index: string, release: number, indexed: number, removed: number, skipped?: boolean, mirrored?: number, oversizedCount?: number, oversized?: string[] }|null} */
  let result = $state(null);
  const fmt = $derived(new Fmt(i18n.lang));
  const valid = $derived(namespace.length <= 64 && NAMESPACE_RE.test(namespace));
  function close() { result = null; asking = false; onclose(); }
  async function sync() {
    busy = true;
    try { result = /** @type {any} */ (await api.post(`/services/${sid}/atc-search/sync/content/${encodeURIComponent(namespace)}`)); onsynced(); }
    catch (e) { failure.show(e); } finally { busy = false; asking = false; }
  }
</script>

<Dialog {failure} help={t('help.dialog.contentSync')} {open} title={t('se.contentSync')} onclose={close}>
  <div class="stack">
    <p class="small muted no-margin">{t('se.contentSyncDesc')}</p>
    <div class="field"><FieldLabel for="sy-ns" help={t('help.search.namespace')}>{t('se.contentNamespace')}</FieldLabel><input id="sy-ns" class="input mono" bind:value={namespace} maxlength="64" autocomplete="off" oninput={() => { result = null; }} /></div>
    {#if result}
      {#if result.skipped}<Notice tone="warn">{t('se.contentSyncSkipped', { release: result.release, mirrored: result.mirrored ?? '' })}</Notice>
      {:else}
        <dl class="kv">
          <dt>{t('se.name')}</dt><dd><a href="/atc-search/{sid}/indexes/{result.index}"><code>{result.index}</code></a></dd>
          <dt>{t('se.contentRelease')}</dt><dd>{result.release}</dd>
          <dt>{t('se.contentIndexed')}</dt><dd>{fmt.int(result.indexed)}</dd>
          <dt>{t('se.contentRemoved')}</dt><dd>{fmt.int(result.removed)}</dd>
        </dl>
        {#if result.oversizedCount}
          {const shown = $derived(result.oversized ?? [])}
          <Notice tone="warn">
            {t('se.contentOversized', { count: fmt.int(result.oversizedCount) })}
            {#if result.oversizedCount > shown.length}{t('se.contentOversizedFirst', { shown: fmt.int(shown.length) })}{/if}
          </Notice>
          <ul class="small break-all no-margin">{#each shown as id (id)}<li><code>{id}</code></li>{/each}</ul>
        {/if}
      {/if}
    {/if}
  </div>
  {#snippet footer()}<button class="btn" onclick={close} disabled={busy}>{t('common.close')}</button><button class="btn primary" onclick={() => { asking = true; }} disabled={busy || !valid}>{t('se.contentSyncRun')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={asking} title={t('se.contentSync')} message={t('se.contentSyncConfirm', { namespace })} irreversible={false} confirmLabel={t('se.contentSyncRun')} {busy} onconfirm={sync} oncancel={() => { asking = false; }} />
