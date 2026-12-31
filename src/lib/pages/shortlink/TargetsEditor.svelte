<script>
  /**
   * Targeting rules of a link: where visitors go by country, device and language, with a weight for
   * splitting traffic between matching targets. Empty means every visitor goes to the link's own URL.
   * The parent saves only when `LinkTargets.check(rows)` is null.
   */
  import Icon from '#lib/components/Icon.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { LinkTargets } from '#lib/client/link-targets.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ rows: import('#lib/client/link-targets.js').TargetRow[], idPrefix: string }} */
  let { rows = $bindable(), idPrefix } = $props();
  const problem = $derived(LinkTargets.check(rows));
</script>

<div class="stack">
  {#each rows as r, i (i)}
    <div class="target">
      <div class="field wide"><FieldLabel for="{idPrefix}-t{i}-url" help={t('help.sl.targetUrl')}>{t('sl.targetUrl')}</FieldLabel><input id="{idPrefix}-t{i}-url" class="input" type="url" placeholder="https://" bind:value={r.url} maxlength="8192" required /></div>
      <div class="field"><FieldLabel for="{idPrefix}-t{i}-country" help={t('help.sl.targetCountry')}>{t('sl.targetCountry')}</FieldLabel><input id="{idPrefix}-t{i}-country" class="input mono" placeholder="TR, DE" bind:value={r.country} /></div>
      <div class="field"><FieldLabel for="{idPrefix}-t{i}-device" help={t('help.sl.targetDevice')}>{t('sl.targetDevice')}</FieldLabel><input id="{idPrefix}-t{i}-device" class="input mono" placeholder="mobile" bind:value={r.device} /></div>
      <div class="field"><FieldLabel for="{idPrefix}-t{i}-lang" help={t('help.sl.targetLang')}>{t('sl.targetLang')}</FieldLabel><input id="{idPrefix}-t{i}-lang" class="input mono" placeholder="tr, en" bind:value={r.lang} /></div>
      <div class="field"><FieldLabel for="{idPrefix}-t{i}-weight" help={t('help.sl.targetWeight')}>{t('sl.targetWeight')}</FieldLabel><NumberInput id="{idPrefix}-t{i}-weight" min={1} max={100} bind:value={r.weight} /></div>
      <button type="button" class="btn ghost icon sm danger rm" onclick={() => { rows = rows.filter((_, j) => j !== i); }} aria-label={t('common.remove')} title={t('common.remove')}><Icon name="trash" size={14} /></button>
    </div>
  {/each}
  <div class="row wrap">
    {#if rows.length < LinkTargets.MAX}<button type="button" class="btn sm" onclick={() => { rows = [...rows, LinkTargets.blank()]; }}><Icon name="plus" size={14} /> {t('sl.addTarget')}</button>{/if}
    {#if problem}<span class="error small">{t(problem.key, { n: problem.n ?? 0 })}</span>
    {:else if !rows.length}<span class="small faint">{t('sl.noTargets')}</span>{/if}
  </div>
  {#if rows.length}<span class="xs faint">{t('sl.targetsHint')}</span>{/if}
</div>

<style>
  .target { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 90px auto; gap: 10px; align-items: end; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); min-width: 0; }
  .target .field { margin: 0; min-width: 0; }
  .target .field.wide { grid-column: 1 / -2; }
  .target .rm { margin-bottom: 4px; }
  @media (max-width: 700px) {
    .target { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .target .field.wide { grid-column: 1 / -1; }
    .target .rm { grid-column: 1 / -1; justify-self: end; }
  }
</style>
