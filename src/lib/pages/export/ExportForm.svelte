<script>
  import PersonalSources from '#lib/components/PersonalSources.svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** New export: source, format and output options, the source's own filters and an optional completion e-mail. */
  import { untrack } from 'svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import ExportFilters from './ExportFilters.svelte';
  import ExportOutput from './ExportOutput.svelte';
  import { ExportOptions } from '#lib/client/export-options.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sources: any[], busy?: boolean, onsubmit: (body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, sources, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let source = $state('');
  let format = $state('csv');
  /** @type {Record<string, string>} */ let filters = $state({});
  /** @type {Record<string, string>} */ let picked = $state({});
  let compress = $state(false);
  let bom = $state(false);
  let delimiter = $state(',');
  let email = $state('');
  // Reset on open only; a sources reload while the dialog is open must not wipe the form.
  $effect(() => { if (!open) return; untrack(() => { source = sources[0]?.id ?? ''; format = 'csv'; filters = {}; picked = {}; compress = false; bom = false; delimiter = ','; email = ''; }); });
  const spec = $derived(sources.find((s) => s.id === source));
  const missing = $derived(Object.entries(spec?.filters ?? {}).some(([name, f]) => /** @type {any} */ (f).required && !(filters[name] ?? '').trim()));
  /** @param {string} id */
  function pickSource(id) { source = id; filters = {}; picked = {}; if (!(sources.find((s) => s.id === id)?.formats ?? ['csv']).includes(format)) format = 'csv'; }
  function submit() {
    const f = Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    onsubmit({ source, ...ExportOptions.body({ format, columns: spec?.columns ?? [], picked, compress, bom, delimiter }), ...(Object.keys(f).length ? { filters: f } : {}), ...(email.trim() ? { notifyEmail: email.trim() } : {}) });
  }
</script>

<Dialog help={t('help.dialog.export')} {open} {failure} title={t('ex.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !sources.length}<p class="small muted">{t('ex.noSources')}</p>{:else}
      <div class="field"><FieldLabel for="xf-source" help={t('help.ex.source')}>{t('ex.source')}</FieldLabel>
        <select id="xf-source" class="select" value={source} onchange={(e) => pickSource(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{#each sources as s (s.id)}<option value={s.id}>{s.label} ({s.id}){s.personal ? ` · ${t('ex.personal')}` : ''}</option>{/each}</select><PersonalSources {sources} /></div>
      <ExportOutput {spec} bind:format bind:picked bind:compress bind:bom bind:delimiter prefix="xf" />
      <ExportFilters {spec} bind:filters prefix="xf" />
      <div class="field"><FieldLabel for="xf-email" help={t('help.ex.email')}>{t('ex.notifyEmail')}</FieldLabel><input id="xf-email" class="input" type="email" bind:value={email} maxlength="254" placeholder="ops@example.com" /><span class="hint">{t('ex.notifyHint')}</span></div>
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !source || missing}>{t('ex.create')}</button>
  {/snippet}
</Dialog>
