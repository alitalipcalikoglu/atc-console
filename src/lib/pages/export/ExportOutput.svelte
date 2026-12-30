<script>
  /** Output options of an export: format, column picker with header names, gzip, and the CSV delimiter and byte order mark. */
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import { ExportOptions } from '#lib/client/export-options.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ spec: any, format: string, picked: Record<string, string>, compress: boolean, bom: boolean, delimiter: string, prefix?: string }} `picked` maps a ticked column to its header text. */
  let { spec, format = $bindable('csv'), picked = $bindable({}), compress = $bindable(false), bom = $bindable(false), delimiter = $bindable(','), prefix = 'xo' } = $props();
  const formats = $derived(ExportOptions.FORMATS.filter((f) => !spec?.formats || spec.formats.includes(f)));
  const columns = $derived(/** @type {string[]} */ (spec?.columns ?? []));
  /** @param {string} key @param {boolean} on */
  function tick(key, on) {
    const next = { ...picked };
    if (on) next[key] = next[key] ?? ''; else delete next[key];
    picked = next;
  }
  $effect(() => { if (!ExportOptions.canCompress(format) && compress) compress = false; });
</script>

<div class="field"><span class="small field-label">{t('ex.format')}<HelpTip text={t('help.ex.format')} /></span>
  <div class="seg" role="group" aria-label={t('ex.format')}>{#each formats as f (f)}<button type="button" aria-pressed={format === f} onclick={() => { format = f; }}>{f === 'xlsx' ? 'XLSX' : f === 'csv' ? 'CSV' : 'NDJSON'}</button>{/each}</div></div>

{#if columns.length}
  <fieldset class="stack plain">
    <legend class="small field-label">{t('ex.columns')}<HelpTip text={t('help.ex.columns')} for="{prefix}-cols" /></legend>
    <p class="xs faint no-margin">{t('ex.columnsHint')}</p>
    <div class="cols">
      {#each columns as c (c)}
        <div class="col-row">
          <label class="checkbox small"><input type="checkbox" data-help-group="{prefix}-cols" checked={c in picked} onchange={(e) => tick(c, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} /> <span class="mono">{c}</span></label>
          {#if c in picked}<input id="{prefix}-h-{c}" data-help-group="{prefix}-cols" class="input hdr" value={picked[c]} oninput={(e) => { picked = { ...picked, [c]: /** @type {HTMLInputElement} */ (e.currentTarget).value }; }} maxlength="200" placeholder={t('ex.header')} aria-label={t('ex.headerOf', { c })} />{/if}
        </div>
      {/each}
    </div>
  </fieldset>
{/if}

{#if ExportOptions.canCompress(format)}
  <div class="field"><span class="small field-label">{t('ex.compress')}<HelpTip text={t('help.ex.compress')} /></span><Switch checked={compress} label={t('ex.compress')} onchange={(next) => { compress = next; }} /><span class="hint">{t('ex.compressHint')}</span></div>
{/if}
{#if format === 'csv'}
  <div class="row wrap facts">
    <div class="field"><FieldLabel for="{prefix}-delim" help={t('help.ex.delimiter')}>{t('ex.delimiter')}</FieldLabel><select id="{prefix}-delim" class="select" bind:value={delimiter}>{#each ExportOptions.DELIMITERS as d (d)}<option value={d}>{t(`ex.delim.${d === ',' ? 'comma' : d === ';' ? 'semicolon' : 'tab'}`)}</option>{/each}</select></div>
    <div class="field"><span class="small field-label">{t('ex.bom')}<HelpTip text={t('help.ex.bom')} /></span><Switch checked={bom} label={t('ex.bom')} onchange={(next) => { bom = next; }} /></div>
  </div>
{/if}

<style>
  fieldset.plain { border: 0; padding: 0; margin: 0; min-width: 0; }
  .field-label { font-weight: 550; color: var(--text-2); }
  .no-margin { margin: 0; }
  .cols { display: grid; gap: 6px; max-height: 220px; overflow: auto; }
  .col-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0; }
  .hdr { flex: 1 1 140px; min-width: 0; max-width: 260px; }
  .facts { gap: 16px; align-items: flex-end; }
</style>
