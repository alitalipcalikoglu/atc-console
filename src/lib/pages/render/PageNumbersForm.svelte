<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Page numbering of a layout: style (1, i, a), first number, a format with {n} and {total}, capitals for roman and alpha. Edits the layout's `pageNumbers` in the editor; nothing is sent until the template is previewed or published. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, current: any, onsubmit: (pageNumbers: Record<string, unknown>|null) => void, onclose: () => void }} */
  let { open, current, onsubmit, onclose } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let style = $state('decimal');
  let startAt = $state('1');
  let format = $state('');
  let uppercase = $state(false);
  $effect(() => { if (!open) return; style = current?.style ?? 'decimal'; startAt = String(current?.startAt ?? 1); format = current?.format ?? ''; uppercase = current?.uppercase === true; });
  const start = $derived(Number(startAt));
  const valid = $derived(Number.isInteger(start) && start >= 1 && start <= 100000 && format.length <= 100);
  function submit() {
    if (!valid) return;
    onsubmit({ style, ...(start !== 1 ? { startAt: start } : {}), ...(format.trim() ? { format: format.trim() } : {}), ...(style !== 'decimal' && uppercase ? { uppercase: true } : {}) });
  }
</script>

<Dialog help={t('help.dialog.pageNumbers')} {open} title={t('rd.pageNumbers')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <p class="small muted" style="margin:0">{t('rd.pageNumbersDesc')}</p>
    <div class="field"><FieldLabel for="pn-style" help={t('help.rd.pnStyle')}>{t('rd.pnStyle')}</FieldLabel><select id="pn-style" class="select" bind:value={style}>{#each ['decimal', 'roman', 'alpha'] as s (s)}<option value={s}>{t(`rd.pn.${s}`)}</option>{/each}</select></div>
    <div class="field"><FieldLabel for="pn-start" help={t('help.rd.pnStart')}>{t('rd.pnStart')}</FieldLabel><input id="pn-start" class="input" type="number" min="1" max="100000" step="1" bind:value={startAt} required /></div>
    <div class="field"><FieldLabel for="pn-format" help={t('help.rd.pnFormat')}>{t('rd.pnFormat')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="pn-format" class="input mono" bind:value={format} maxlength="100" placeholder="Page {'{n}'} / {'{total}'}" /><span class="hint">{t('rd.pnFormatHint')}</span></div>
    {#if style !== 'decimal'}<div class="field"><span class="small field-label">{t('rd.pnUppercase')}<HelpTip text={t('help.rd.pnUppercase')} /></span><Switch checked={uppercase} label={t('rd.pnUppercase')} onchange={(next) => { uppercase = next; }} /></div>{/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    {#if current}<button class="btn" onclick={() => onsubmit(null)}>{t('rd.pnRemove')}</button><span class="grow"></span>{/if}
    <button class="btn" onclick={onclose}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={!valid}>{t('rd.pnApply')}</button>
  {/snippet}
</Dialog>

<style>
  .field-label { font-weight: 550; color: var(--text-2); }
</style>
