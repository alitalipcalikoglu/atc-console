<script>
  import { Changes } from '#lib/client/changes.js';
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create or edit an index. Editing sends only the fields that changed. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  const WEIGHT = { min: 0, max: 100, integer: false };
  let name = $state('');
  let description = $state('');
  let facets = $state('');
  /** @type {number|null} */ let wTitle = $state(5);
  /** @type {number|null} */ let wBody = $state(1);
  /** @type {number|null} */ let wTags = $state(3);
  let language = $state('none');
  let typoTolerance = $state(false);
  /** What an edit would have sent when the dialog opened. @type {Record<string, unknown>} */
  let opened = {};
  $effect(() => {
    if (!open) return;
    untrack(() => {
      name = initial?.name ?? ''; description = initial?.description ?? ''; facets = (initial?.facets ?? []).join(', ');
      wTitle = initial?.weights?.title ?? 5; wBody = initial?.weights?.body ?? 1; wTags = initial?.weights?.tags ?? 3; language = initial?.language ?? 'none'; typoTolerance = initial?.typoTolerance === true;
      opened = fields();
    });
  });
  const fields = () => ({ description: description.trim(), weights: { title: Number(wTitle), body: Number(wBody), tags: Number(wTags) }, facets: [...new Set(facets.split(',').map((s) => s.trim()).filter(Boolean))], language, typoTolerance });
  const valid = $derived(Boolean(initial || name.trim()) && [wTitle, wBody, wTags].every((w) => NumberField.valid(w, WEIGHT)));
  function build() {
    return initial ? Changes.of(fields(), opened) : { name: name.trim(), ...fields() };
  }
  function submit() { if (valid) onsubmit(build()); }
</script>

<Dialog help={t('help.dialog.seIndex')} {open} {failure} title={initial ? t('se.edit') : t('se.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}<div class="field"><FieldLabel for="if-name" help={t('help.se.name')}>{t('se.name')}</FieldLabel><input id="if-name" class="input mono" bind:value={name} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="products" /><span class="hint">{t('se.nameHint')}</span></div>{/if}
    <div class="field"><FieldLabel for="if-desc" help={t('help.se.description')}>{t('fl.description')}</FieldLabel><input id="if-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="field"><span class="small group-label">{t('se.weights')}</span>
      <div class="grid weights">
        <div class="field"><FieldLabel for="if-wt" help={t('help.se.wTitle')}>{t('se.title.w')}</FieldLabel><NumberInput id="if-wt" {...WEIGHT} bind:value={wTitle} /></div>
        <div class="field"><FieldLabel for="if-wb" help={t('help.se.wBody')}>{t('se.body.w')}</FieldLabel><NumberInput id="if-wb" {...WEIGHT} bind:value={wBody} /></div>
        <div class="field"><FieldLabel for="if-wg" help={t('help.se.wTags')}>{t('se.tags.w')}</FieldLabel><NumberInput id="if-wg" {...WEIGHT} bind:value={wTags} /></div>
      </div><span class="hint">{t('se.weightsHint')}</span></div>
    <div class="field"><FieldLabel for="if-facets" help={t('help.se.facets')}>{t('se.facetKeys')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="if-facets" class="input mono" bind:value={facets} placeholder="brand, color, tags" /><span class="hint">{t('se.facetKeysHint')}</span></div>
    <div class="field"><FieldLabel for="if-lang" help={t('help.se.language')}>{t('se.language')}</FieldLabel><select id="if-lang" class="select" bind:value={language}><option value="none">{t('se.language.none')}</option><option value="tr">{t('se.language.tr')}</option></select><span class="hint">{t('se.languageHint')}</span></div>
    <div class="field"><span class="small group-label">{t('se.typoTolerance')}<HelpTip text={t('help.se.typoTolerance')} /></span><Switch checked={typoTolerance} label={t('se.typoTolerance')} onchange={(next) => { typoTolerance = next; }} /><span class="hint">{t('se.typoToleranceHint')}</span></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('se.create')}</button>
  {/snippet}
</Dialog>

<style>
  .weights { grid-template-columns: repeat(3, 1fr); gap: 10px; }
</style>
