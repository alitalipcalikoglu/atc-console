<script>
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Set or replace a subject override: custom windows (sliding policy) or a capacity and rate (bucket
   * policy), or a block (a limit or capacity of 0); optional note and expiry. PUT replaces, so the whole body is sent.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import LimitsEditor from '#lib/components/LimitsEditor.svelte';
  import { LimitRows } from '#lib/client/limits.js';
  import { Fmt } from '#lib/client/format.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, subject?: string, initial?: any, policy?: any, busy?: boolean, onsubmit: (subject: string, body: any) => void, onclose: () => void }} */
  let { open, subject = '', initial = null, policy = null, busy = false, onsubmit, onclose } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let subj = $state('');
  let mode = $state('limits');
  let note = $state('');
  let expiresAt = $state('');
  let capacity = $state('');
  let rate = $state('');
  /** @type {import('#lib/client/limits.js').LimitRow[]} */ let rows = $state([LimitRows.blank()]);
  const bucket = $derived(Boolean(policy) && policy.algorithm !== 'sliding');
  const rateField = $derived(policy?.algorithm === 'leaky_bucket' ? 'drainPerSec' : 'refillPerSec');
  $effect(() => {
    if (!open) return;
    subj = initial?.subject ?? subject; note = initial?.note ?? ''; expiresAt = Fmt.localInput(initial?.expiresAt);
    mode = initial?.blocked ? 'block' : 'limits';
    const src = initial && !initial.blocked ? initial.limits : policy?.limits;
    rows = src?.length ? LimitRows.fromLimits(src) : [LimitRows.blank()];
    capacity = String(initial && !initial.blocked && initial.capacity != null ? initial.capacity : policy?.capacity ?? 100);
    rate = initial && !initial.blocked && initial.rate != null ? String(initial.rate) : '';
  });
  const expiryOk = $derived(!expiresAt || Date.parse(expiresAt) > Date.now());
  const capacityOk = $derived(/^\d{1,10}$/.test(capacity.trim()) && Number(capacity) <= 1_000_000_000);
  const rateOk = $derived(rate.trim() === '' || (Number(rate) > 0 && Number(rate) <= 1_000_000));
  const valid = $derived(subj.trim().length > 0 && subj.trim().length <= 200 && expiryOk && (mode === 'block' || (bucket ? capacityOk && rateOk : LimitRows.valid(rows))));
  function submit() {
    if (!valid) return;
    /** @type {Record<string, unknown>} */
    const body = { note: note.trim(), expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null };
    if (bucket) { body.capacity = mode === 'block' ? 0 : Number(capacity); if (mode !== 'block' && rate.trim()) body[rateField] = Number(rate); }
    else body.limits = mode === 'block' ? [{ window: 3600, limit: 0 }] : LimitRows.toLimits(rows);
    onsubmit(subj.trim(), body);
  }
</script>

<Dialog help={t('help.dialog.rlOverride')} {open} title={initial ? t('rl.editOverride') : t('rl.addOverride')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="field"><FieldLabel for="of-subject" help={t('help.rl.subject')}>{t('rl.subject')}</FieldLabel><input id="of-subject" class="input mono" bind:value={subj} maxlength="200" required disabled={Boolean(initial)} placeholder="key_7f3a" /><span class="hint">{t('rl.subjectHint')}</span></div>
    <div class="field"><span class="small" style="font-weight:550;color:var(--text-2)">{t('rl.overrideKind')}<HelpTip text={t('help.rl.overrideKind')} /></span>
      <div class="seg" role="group"><button type="button" aria-pressed={mode === 'limits'} onclick={() => { mode = 'limits'; }}>{bucket ? t('rl.customBucket') : t('rl.customLimits')}</button><button type="button" aria-pressed={mode === 'block'} onclick={() => { mode = 'block'; }}>{t('rl.block')}</button></div>
    </div>
    {#if mode === 'limits' && bucket}
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">
        <div class="field"><FieldLabel for="of-capacity" help={t('help.rl.capacity')}>{t('rl.capacity')}</FieldLabel><input id="of-capacity" class="input" type="number" min="0" max="1000000000" step="1" bind:value={capacity} required /></div>
        <div class="field"><FieldLabel for="of-rate" help={t('help.rl.overrideRate')}>{policy?.algorithm === 'leaky_bucket' ? t('rl.drainPerSec') : t('rl.refillPerSec')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="of-rate" class="input" type="number" min="0" step="any" bind:value={rate} placeholder={String(policy?.refillPerSec ?? policy?.drainPerSec ?? '')} /></div>
      </div>
      <span class="xs faint">{t('rl.overrideBucketHint')}</span>
    {:else if mode === 'limits'}<div class="field"><LimitsEditor bind:rows /><span class="hint">{t('rl.overrideLimitsHint')}</span></div>
    {:else}<p class="small muted" style="margin:0">{t('rl.blockHint')}</p>{/if}
    <div class="field"><FieldLabel for="of-note" help={t('help.rl.note')}>{t('rl.note')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="of-note" class="input" bind:value={note} maxlength="500" /></div>
    <div class="field"><FieldLabel for="of-exp" help={t('help.rl.expires')}>{t('rl.expiresAt')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="of-exp" class="input" type="datetime-local" bind:value={expiresAt} />{#if !expiryOk}<span class="error">{t('rl.expiryPast')}</span>{:else}<span class="hint">{t('rl.expiresHint')}</span>{/if}</div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{t('common.save')}</button>
  {/snippet}
</Dialog>
