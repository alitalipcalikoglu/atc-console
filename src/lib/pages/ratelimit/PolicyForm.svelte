<script>
  import { Changes } from '#lib/client/changes.js';
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Create or edit a policy: the algorithm (sliding windows, token bucket, leaky bucket), its numbers and
   * the dry-run flag. Editing sends only what changed; a changed algorithm sends its complete definition
   * (the service then forgets the policy's counters and overrides, which the page confirms first).
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import LimitsEditor from '#lib/components/LimitsEditor.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import { LimitRows } from '#lib/client/limits.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  const ALGORITHMS = ['sliding', 'token_bucket', 'leaky_bucket'];
  const CAPACITY = { min: 0, max: 1_000_000_000 };
  const RATE = { above: 0, max: 1_000_000, integer: false };
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let name = $state('');
  let description = $state('');
  let algorithm = $state('sliding');
  let dryRun = $state(false);
  /** @type {number|null} */ let capacity = $state(100);
  /** @type {number|null} */ let rate = $state(10);
  /** @type {import('#lib/client/limits.js').LimitRow[]} */ let rows = $state([LimitRows.blank()]);
  /** What an edit would have sent when the dialog opened, and the algorithm it was made for. @type {{ algorithm: string, fields: Record<string, unknown> }} */
  let opened = { algorithm: 'sliding', fields: {} };
  $effect(() => {
    if (!open) return;
    untrack(() => {
      name = initial?.name ?? ''; description = initial?.description ?? '';
      algorithm = initial?.algorithm ?? 'sliding'; dryRun = initial?.dryRun ?? false;
      rows = initial?.limits?.length ? LimitRows.fromLimits(initial.limits) : [LimitRows.blank()];
      capacity = initial?.capacity ?? 100;
      rate = initial?.refillPerSec ?? initial?.drainPerSec ?? 10;
      opened = { algorithm, fields: { description: description.trim(), dryRun, ...definition() } };
    });
  });
  const rateField = $derived(algorithm === 'leaky_bucket' ? 'drainPerSec' : 'refillPerSec');
  const bucket = $derived(algorithm !== 'sliding');
  const capacityOk = $derived(NumberField.valid(capacity, CAPACITY));
  const rateOk = $derived(NumberField.valid(rate, RATE));
  const valid = $derived(Boolean(initial || /^[a-z0-9]+([.\-_][a-z0-9]+)*$/.test(name.trim())) && (bucket ? capacityOk && rateOk : LimitRows.valid(rows)));
  /** The algorithm's own fields. */
  const definition = () => (bucket ? { capacity: Number(capacity), [rateField]: Number(rate) } : { limits: LimitRows.toLimits(rows) });
  function build() {
    const base = { description: description.trim(), dryRun };
    if (!initial) return { name: name.trim(), algorithm, ...base, ...definition() };
    // Another algorithm needs the complete new definition; the same one sends only the fields that changed.
    const patch = Changes.of({ ...base, ...definition() }, opened.fields);
    if (algorithm !== opened.algorithm) Object.assign(patch, { algorithm }, definition());
    return patch;
  }
  function submit() { if (valid) onsubmit(build()); }
</script>

<Dialog help={t('help.dialog.rlPolicy')} {open} {failure} title={initial ? t('rl.edit') : t('rl.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}<div class="field"><FieldLabel for="pf-name" help={t('help.rl.name')}>{t('rl.name')}</FieldLabel><input id="pf-name" class="input mono" bind:value={name} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="api" /><span class="hint">{t('rl.nameHint')}</span></div>{/if}
    <div class="field"><FieldLabel for="pf-desc" help={t('help.rl.description')}>{t('rl.description')}</FieldLabel><input id="pf-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="field"><span class="small group-label">{t('rl.algorithm')}<HelpTip text={t('help.rl.algorithm')} /></span>
      <div class="seg" role="group" aria-label={t('rl.algorithm')}>{#each ALGORITHMS as a (a)}<button type="button" aria-pressed={algorithm === a} onclick={() => { algorithm = a; }}>{t(`rl.algorithm.${a}`)}</button>{/each}</div>
      <span class="hint">{t(`rl.algorithmHint.${algorithm}`)}</span>
      {#if initial && algorithm !== initial.algorithm}<span class="small warn-text">{t('rl.algorithmChangeWarn')}</span>{/if}
    </div>
    {#if bucket}
      <div class="grid field-grid narrow">
        <div class="field"><FieldLabel for="pf-capacity" help={t('help.rl.capacity')}>{t('rl.capacity')}</FieldLabel><NumberInput id="pf-capacity" {...CAPACITY} bind:value={capacity} /></div>
        <div class="field"><FieldLabel for="pf-rate" help={algorithm === 'leaky_bucket' ? t('help.rl.drainPerSec') : t('help.rl.refillPerSec')}>{algorithm === 'leaky_bucket' ? t('rl.drainPerSec') : t('rl.refillPerSec')}</FieldLabel><NumberInput id="pf-rate" {...RATE} bind:value={rate} /></div>
      </div>
      <span class="xs faint">{t('rl.capacityHint')}</span>
    {:else}
      <div class="field"><span class="small group-label">{t('rl.limits')}<HelpTip text={t('help.rl.limits')} /></span><LimitsEditor bind:rows /><span class="hint">{t('rl.limitsHint')}</span></div>
    {/if}
    <div class="row loose"><Switch checked={dryRun} onchange={(v) => { dryRun = v; }} label={t('rl.dryRun')} /><span class="small">{t('rl.dryRun')}<HelpTip text={t('help.rl.dryRun')} /></span></div>
    <span class="xs faint pull-up">{t('rl.dryRunHint')}</span>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('rl.create')}</button>
  {/snippet}
</Dialog>
