<script>
  import { untrack } from 'svelte';
  /** Import a flat or nested JSON object into one locale; shows the service's report afterwards. */
  import Dialog from '#lib/components/Dialog.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, ns: any, busy?: boolean, report?: any, onsubmit: (locale: string, strings: object, mode: 'merge'|'replace', dryRun: boolean) => void, onclose: () => void }} */
  let { open, ns, busy = false, report = null, onsubmit, onclose, failure = undefined } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  let locale = $state('');
  let text = $state('');
  /** @type {'merge'|'replace'} */ let mode = $state('merge');
  let confirm = $state(false);
  $effect(() => { if (!open) return; untrack(() => { locale = ns?.defaultLocale ?? ''; text = ''; mode = 'merge'; confirm = false; }); });
  // A report belongs to the mode and file it was made for.
  const stale = $derived(report && (report.mode !== mode || report.locale !== locale));
  const parsed = $derived.by(() => { try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } });
  /** @param {Event} e */
  async function pick(e) {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (file) text = await file.text();
  }
</script>

<Dialog {failure} help={t('help.dialog.ctImport')} {open} title={t('ct.import')} {onclose} wide>
  <div class="stack">
    <p class="small muted">{t('ct.importHint')}</p>
    <div class="row wrap">
      <select id="ct-import-locale" class="select fit" bind:value={locale} aria-label={t('ct.locale')}>{#each ns?.locales ?? [] as l (l.locale)}<option value={l.locale}>{l.locale}{l.locale === ns.defaultLocale ? ` (${t('ct.default')})` : ''}</option>{/each}</select><HelpTip text={t('help.ct.importLocale')} for="ct-import-locale" />
      <label class="btn sm"><input id="ct-import-file" data-help-group="ct-import" type="file" accept="application/json,.json" class="sr-only" onchange={pick} />{t('ct.importFile')}</label>
    </div>
    <textarea id="ct-import" class="textarea mono" rows="12" bind:value={text} placeholder={'{\n  "nav": { "home": "Home" },\n  "cart.items": "{count} items"\n}'} aria-label={t('ct.import')}></textarea><HelpTip text={t('help.ct.importText')} for="ct-import" />
    {#if text.trim() && !parsed}<span class="small danger-text">{t('ct.importInvalid')}</span>{:else if parsed}<span class="small faint">{t('ct.importReady', { n: fmt.int(Object.keys(parsed).length) })}</span>{/if}
    <div class="field"><span class="small group-label">{t('ct.importMode')}<HelpTip text={t('help.ct.importMode')} /></span>
      <div class="seg" role="group" aria-label={t('ct.importMode')}><button type="button" aria-pressed={mode === 'merge'} onclick={() => { mode = 'merge'; }}>{t('ct.mode.merge')}</button><button type="button" aria-pressed={mode === 'replace'} onclick={() => { mode = 'replace'; }}>{t('ct.mode.replace')}</button></div>
      <span class="hint">{t(mode === 'merge' ? 'ct.mode.mergeHint' : 'ct.mode.replaceHint')}</span></div>
    {#if report}
      {#if report.dryRun}<Notice icon="info">{t('ct.dryRunNote')}</Notice>{/if}
      {#if stale}<p class="xs faint">{t('ct.reportStale')}</p>{/if}
      <div class="grid tile-grid">
        {#if report.mode === 'replace'}<Stat label={t('ct.removedKeys')} value={fmt.int(report.removed)} tone={report.removed ? 'warn' : ''} />{/if}
        <Stat label={t('ct.added')} value={fmt.int(report.added)} />
        <Stat label={t('common.updated')} value={fmt.int(report.updated)} />
        <Stat label={t('ct.unchanged')} value={fmt.int(report.unchanged)} />
        <Stat label={t('ct.invalid')} value={fmt.int(report.invalidCount)} tone={report.invalidCount ? 'warn' : ''} />
      </div>
      {#if report.removedKeys?.length}
        <div class="field"><span class="small group-label">{t('ct.removedKeysList', { n: report.removedKeys.length, m: fmt.int(report.removed) })}</span>
          <div class="removed mono xs">{#each report.removedKeys as k (k)}<span class="badge plain">{k}</span>{/each}</div></div>
      {/if}
      {#if report.invalid.length}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('ct.key')}</th><th>{t('common.details')}</th></tr></thead>
          <tbody>{#each report.invalid as i, n (n)}<tr><td><code class="truncate key">{i.key}</code></td><td class="small">{i.reason}</td></tr>{/each}</tbody>
        </table></div>
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.close')}</button>
    <button class="btn" onclick={() => parsed && onsubmit(locale, parsed, mode, true)} disabled={busy || !parsed || !locale}>{t('ct.preview')}</button>
    <button class="btn primary" onclick={() => { if (!parsed) return; if (mode === 'replace') confirm = true; else onsubmit(locale, parsed, mode, false); }} disabled={busy || !parsed || !locale}>{t('ct.import')}</button>
  {/snippet}
</Dialog>

<Confirm {failure} open={confirm} title={t('ct.importReplace')} message={t('ct.importReplaceDesc', { l: locale, n: report && !stale && report.dryRun ? report.removed : '?' })} danger typeWord={ns?.name} confirmLabel={t('ct.import')} {busy} onconfirm={() => { confirm = false; if (parsed) onsubmit(locale, parsed, 'replace', false); }} oncancel={() => { confirm = false; }} />

<style>
  .removed { display: flex; flex-wrap: wrap; gap: 4px; max-height: 120px; overflow: auto; }
  .key { max-width: 220px; display: block; }
</style>
