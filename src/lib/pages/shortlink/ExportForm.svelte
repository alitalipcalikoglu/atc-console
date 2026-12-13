<script>
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Export the click log of one link as CSV or NDJSON. The file streams from the service through the
   * console session, so the dialog only builds the download URL; nothing is held in the browser.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, sid: string, code: string, onclose: () => void }} */
  let { open, sid, code, onclose } = $props();
  let format = $state('csv');
  let from = $state('');
  let to = $state('');
  $effect(() => { if (open) { format = 'csv'; from = ''; to = ''; } });
  const fromMs = $derived(from ? new Date(from).getTime() : null);
  const toMs = $derived(to ? new Date(to).getTime() : null);
  const rangeBad = $derived(fromMs !== null && toMs !== null && fromMs >= toMs);
  const href = $derived.by(() => {
    const p = new URLSearchParams({ format });
    if (fromMs !== null && !Number.isNaN(fromMs)) p.set('from', new Date(fromMs).toISOString());
    if (toMs !== null && !Number.isNaN(toMs)) p.set('to', new Date(toMs).toISOString());
    return `/api/services/${sid}/atc-shortlink/links/${encodeURIComponent(code)}/clicks/export?${p}`;
  });
</script>

<Dialog help={t('help.dialog.slExport')} {open} title={t('sl.exportTitle')} {onclose}>
  <form {@attach FormValidation.attach} class="stack" onsubmit={(e) => e.preventDefault()}>
    <p class="small muted" style="margin:0">{t('sl.exportDesc')}</p>
    <div class="field">
      <span class="small" style="font-weight:550;color:var(--text-2)">{t('sl.exportFormat')}</span>
      <div class="seg" role="group" aria-label={t('sl.exportFormat')}>{#each ['csv', 'ndjson'] as f (f)}<button type="button" aria-pressed={format === f} onclick={() => { format = f; }}>{f.toUpperCase()}</button>{/each}</div>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
      <div class="field"><FieldLabel for="slx-from" help={t('help.sl.exportFrom')}>{t('sl.exportFrom')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="slx-from" class="input" type="datetime-local" bind:value={from} /></div>
      <div class="field"><FieldLabel for="slx-to" help={t('help.sl.exportTo')}>{t('sl.exportTo')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="slx-to" class="input" type="datetime-local" bind:value={to} aria-invalid={rangeBad ? 'true' : undefined} />{#if rangeBad}<span class="error">{t('sl.exportRangeBad')}</span>{/if}</div>
    </div>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose}>{t('common.close')}</button>
    {#if rangeBad}<button class="btn primary" disabled><Icon name="download" size={16} /> {t('sl.exportDownload')}</button>
    {:else}<a class="btn primary" {href} download onclick={() => { setTimeout(onclose, 300); }}><Icon name="download" size={16} /> {t('sl.exportDownload')}</a>{/if}
  {/snippet}
</Dialog>
