<script>
  /** The source's own filters as form fields (an enum is a select); shared by the export and the schedule forms. */
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ spec: any, filters: Record<string, string>, prefix?: string }} */
  let { spec, filters = $bindable({}), prefix = 'xf' } = $props();
  const fields = $derived(/** @type {[string, any][]} */ (Object.entries(spec?.filters ?? {})));
  /** `actionPrefix` → `Action prefix`. @param {string} name */
  const human = (name) => { if (name === 'q') return t('common.search'); const s = name.replace(/([A-Z])/g, ' $1').toLowerCase(); return s[0].toUpperCase() + s.slice(1); };
</script>

<fieldset class="stack plain">
  <legend class="small field-label">{t('ex.filters')}</legend>
  {#if !fields.length}<p class="xs faint">{t('ex.noFilters')}</p>{/if}
  {#each fields as [name, f] (name)}
    <div class="field"><FieldLabel for="{prefix}-{name}" help={f.description || t('help.ex.filter')}>{human(name)}{#if f.required}<span class="faint note">({t('ex.required')})</span>{/if}</FieldLabel>
      {#if f.enum}<select id="{prefix}-{name}" class="select" bind:value={filters[name]}><option value="">–</option>{#each f.enum as v (v)}<option value={v}>{v}</option>{/each}</select>
      {:else}<input id="{prefix}-{name}" class="input" bind:value={filters[name]} required={f.required} maxlength={f.maxLength ?? 200} placeholder={f.format === 'date-time' ? '2026-10-01T00:00:00Z' : ''} />{/if}
    </div>
  {/each}
</fieldset>

<style>
  .note { margin-left: 6px; }
  fieldset.plain { border: 0; padding: 0; margin: 0; min-width: 0; }
  .field-label { font-weight: 550; color: var(--text-2); }
  legend { padding: 0; margin-bottom: 8px; }
</style>
