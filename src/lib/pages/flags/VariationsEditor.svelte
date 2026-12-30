<script>
  /**
   * Multivariate arms of one environment: key, served value and weight per arm. Empty means a plain
   * flag; the parent decides whether the list is saveable through `Variations.check`.
   */
  import Icon from '#lib/components/Icon.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import ValueInput from './ValueInput.svelte';
  import { Variations } from '#lib/client/variations.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @typedef {{ key: string, value: unknown, weight: number }} Variation */
  /** @type {{ kind: 'string'|'number'|'json', variations: Variation[], onchange: (v: Variation[]) => void, disabled?: boolean, defaultValue: unknown, idPrefix: string }} */
  let { kind, variations, onchange, disabled = false, defaultValue, idPrefix } = $props();
  const problem = $derived(Variations.check(variations));
  /** @param {number} i @param {Partial<Variation>} patch */
  function update(i, patch) { onchange(variations.map((v, j) => (j === i ? { ...v, ...patch } : v))); }
  /** Adds an arm and re-spreads the weights evenly; a first click creates the two arms a multivariate flag needs. */
  function add() {
    const next = variations.length ? [...variations, { key: '', value: defaultValue, weight: 0 }] : [{ key: 'a', value: defaultValue, weight: 0 }, { key: 'b', value: defaultValue, weight: 0 }];
    const w = Variations.evenWeights(next.length);
    onchange(next.map((v, i) => ({ ...v, weight: w[i] })));
  }
  /** @param {number} i */
  function remove(i) { const next = variations.filter((_, j) => j !== i); const w = Variations.evenWeights(Math.max(next.length, 1)); onchange(next.length === 1 ? [] : next.map((v, k) => ({ ...v, weight: w[k] }))); }
</script>

<div class="stack">
  {#each variations as v, i (i)}
    <div class="arm">
      <div class="field"><FieldLabel for="{idPrefix}-var-{i}-key" help={t('help.fl.variationKey')}>{t('fl.key')}</FieldLabel><input id="{idPrefix}-var-{i}-key" class="input mono" value={v.key} {disabled} pattern={'[a-z0-9][a-z0-9_\\-]{0,39}'} oninput={(e) => update(i, { key: /** @type {HTMLInputElement} */ (e.currentTarget).value })} /></div>
      <div class="field grow"><FieldLabel for="{idPrefix}-var-{i}-value" help={t('help.fl.variationValue')}>{t('fl.serves')}</FieldLabel><ValueInput id="{idPrefix}-var-{i}-value" {kind} value={v.value} {disabled} onchange={(val) => update(i, { value: val })} /></div>
      <div class="field"><FieldLabel for="{idPrefix}-var-{i}-weight" help={t('help.fl.variationWeight')}>{t('fl.weight')}</FieldLabel><input id="{idPrefix}-var-{i}-weight" class="input" type="number" min="0" max="100" step="1" value={v.weight} {disabled} oninput={(e) => update(i, { weight: Math.round(Number(/** @type {HTMLInputElement} */ (e.currentTarget).value) || 0) })} /></div>
      {#if !disabled}<button class="btn ghost icon sm danger" onclick={() => remove(i)} aria-label={t('common.remove')} title={t('common.remove')}><Icon name="trash" size={14} /></button>{/if}
    </div>
  {/each}
  <div class="row wrap">
    {#if !disabled && variations.length < Variations.MAX}<button class="btn sm" onclick={add}><Icon name="plus" size={14} /> {t('fl.addVariation')}</button>{/if}
    {#if problem}<span class="error small">{t(problem.key, { n: problem.n ?? 0 })}</span>
    {:else if !variations.length}<span class="small faint">{t('fl.noVariations')}</span>{/if}
  </div>
</div>

<style>
  .arm { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); min-width: 0; }
  .arm .field { flex: 1 1 110px; min-width: 0; margin: 0; }
  .arm .field.grow { flex: 2 1 160px; }
  .arm .btn { flex: none; margin-bottom: 4px; }
</style>
