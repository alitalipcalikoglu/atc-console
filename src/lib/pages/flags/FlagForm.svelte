<script>
  import { Changes } from '#lib/client/changes.js';
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create (key + kind + initial values + prerequisites) or edit (description, tags, prerequisites) dialog. */
  import Dialog from '#lib/components/Dialog.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import ValueInput from './ValueInput.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { Variations } from '#lib/client/variations.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let key = $state('');
  /** @typedef {'boolean'|'string'|'number'|'json'} Kind */
  let kind = $state(/** @type {Kind} */ ('boolean'));
  let description = $state('');
  let tags = $state('');
  /** @type {unknown} */ let value = $state(true);
  /** @type {unknown} */ let offValue = $state(false);
  let enabled = $state(false);
  /** @type {{ flagKey: string, variation: string }[]} */ let prereqs = $state([]);
  const normPrereqs = (/** @type {{ flagKey: string, variation: string }[]} */ list) => list.filter((p) => p.flagKey.trim()).map((p) => ({ flagKey: p.flagKey.trim(), ...(p.variation.trim() ? { variation: p.variation.trim() } : {}) }));
  const initialPrereqs = () => (initial?.prerequisites ?? []).map((/** @type {any} */ p) => ({ flagKey: p.flagKey, variation: p.variation ?? '' }));
  const DEFAULTS = /** @type {const} */ ({ boolean: [true, false], string: ['', ''], number: [0, 0], json: [null, null] });
  /** @type {Kind[]} */
  const KINDS = ['boolean', 'string', 'number', 'json'];
  /** What an edit would have sent when the dialog opened. @type {Record<string, unknown>} */
  let opened = {};
  const edited = () => ({ description: description.trim(), tags: tags.split(',').map((s) => s.trim()).filter(Boolean), prerequisites: normPrereqs(prereqs) });
  $effect(() => { if (!open) return; untrack(() => { key = initial?.key ?? ''; kind = initial?.kind ?? 'boolean'; description = initial?.description ?? ''; tags = (initial?.tags ?? []).join(', '); [value, offValue] = DEFAULTS.boolean; enabled = false; prereqs = initialPrereqs(); opened = edited(); }); });
  const valuesOk = $derived(Boolean(initial) || Variations.numbersOk(kind, [value, offValue]));
  /** @param {Kind} k */
  function pickKind(k) { kind = k; [value, offValue] = DEFAULTS[k]; }
  function submit() {
    if (!valuesOk) return;
    // Only what changed is sent; above all the prerequisites, which under PROTECTED_ENVS open a change request.
    if (initial) { onsubmit(Changes.of(edited(), opened)); return; }
    const { tags: tagList, prerequisites } = edited();
    onsubmit({ key: key.trim(), kind, description: description.trim(), tags: tagList, value, offValue, enabled, ...(prerequisites.length ? { prerequisites } : {}) });
  }
</script>

<Dialog help={t('help.dialog.flag')} {open} {failure} title={initial ? t('fl.edit') : t('fl.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}
      <div class="field"><FieldLabel for="ff-key" help={t('help.fl.key')}>{t('fl.key')}</FieldLabel><input id="ff-key" class="input mono" bind:value={key} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="checkout.new" /><span class="hint">{t('fl.keyHint')}</span></div>
      <div class="field"><span class="small group-label">{t('fl.kind')}<HelpTip text={t('help.fl.kind')} /></span>
        <div class="seg">{#each KINDS as k (k)}<button type="button" aria-pressed={kind === k} onclick={() => pickKind(k)}>{k}</button>{/each}</div></div>
      <div class="grid field-grid compact">
        <div class="field"><FieldLabel for="ff-on" help={t('help.fl.value')}>{t('fl.value')}</FieldLabel><ValueInput id="ff-on" {kind} {value} onchange={(v) => { value = v; }} /></div>
        <div class="field"><FieldLabel for="ff-off" help={t('help.fl.offValue')}>{t('fl.offValue')}</FieldLabel><ValueInput id="ff-off" {kind} value={offValue} onchange={(v) => { offValue = v; }} /></div>
      </div>
      <CheckField id="ff-enabled" bind:checked={enabled} help={t('help.fl.enableEverywhere')}>{t('fl.enableEverywhere')}</CheckField>
    {/if}
    <div class="field"><FieldLabel for="ff-desc" help={t('help.fl.description')}>{t('fl.description')}</FieldLabel><input id="ff-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="field"><FieldLabel for="ff-tags" help={t('help.fl.tags')}>{t('sl.tags')} <span class="faint">({t('sl.tagsHint')})</span></FieldLabel><input id="ff-tags" class="input" bind:value={tags} placeholder="checkout, q4" /></div>
    <div class="field"><span class="small group-label">{t('fl.prerequisites')}<HelpTip text={t('help.fl.prerequisites')} /></span>
      <div class="stack tight">
        {#each prereqs as p, i (i)}
          <div class="row variation">
            <div class="field variation-value"><FieldLabel for="ff-pre-{i}" help={t('help.fl.prereqFlag')}>{t('fl.flag')}</FieldLabel><input id="ff-pre-{i}" class="input mono" bind:value={p.flagKey} pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="checkout.base" /></div>
            <div class="field variation-name"><FieldLabel for="ff-pre-{i}-var" help={t('help.fl.prereqVariation')}>{t('fl.prereqVariation')}</FieldLabel><input id="ff-pre-{i}-var" class="input mono" bind:value={p.variation} pattern={'[a-z0-9][a-z0-9_\\-]{0,39}'} /></div>
            <button type="button" class="btn ghost icon sm danger remove" onclick={() => { prereqs = prereqs.filter((_, j) => j !== i); }} aria-label={t('common.remove')} title={t('common.remove')}><Icon name="trash" size={14} /></button>
          </div>
        {/each}
        <div class="row wrap">{#if prereqs.length < 10}<button type="button" class="btn sm" onclick={() => { prereqs = [...prereqs, { flagKey: '', variation: '' }]; }}><Icon name="plus" size={14} /> {t('fl.addPrereq')}</button>{/if}{#if !prereqs.length}<span class="small faint">{t('fl.noPrereqs')}</span>{/if}</div>
        <span class="hint">{t('fl.prereqHint')}</span>
      </div></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || (!initial && !key.trim()) || !valuesOk}>{initial ? t('common.save') : t('fl.create')}</button>
  {/snippet}
</Dialog>

<style>
  .variation { gap: 8px; align-items: flex-end; flex-wrap: wrap; }
  .variation-value { flex: 2 1 160px; margin: 0; }
  .variation-name { flex: 1 1 120px; margin: 0; }
  .remove { margin-bottom: 4px; }
</style>
