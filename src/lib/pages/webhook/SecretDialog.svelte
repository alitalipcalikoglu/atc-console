<script>
  /** Shows a freshly generated signing secret once, with a copy button. */
  import Dialog from '#lib/components/Dialog.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ secret: string|null, previousValidUntil?: string|null, onclose: () => void }} */
  let { secret, previousValidUntil = null, onclose } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
</script>

<Dialog help={t('help.dialog.whSecret')} open={secret !== null} title={t('wh.secretTitle')} {onclose}>
  <p class="small muted lead">{t('wh.secretOnce')}</p>
  <div class="row shrink"><code class="result grow secret">{secret}</code><CopyButton text={secret ?? ''} /></div>
  {#if previousValidUntil}<p class="small muted follows">{t('wh.secretPrev', { until: fmt.dateTime(previousValidUntil) })}</p>{/if}
  {#snippet footer()}
    <button class="btn primary" onclick={onclose}>{t('common.close')}</button>
  {/snippet}
</Dialog>

<style>
  .secret { max-height: none; }
</style>
