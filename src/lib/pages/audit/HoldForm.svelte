<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Place a legal hold: events whose time falls in [from, to) of one source (or every source) are kept by retention. */
  import { untrack } from 'svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sources: string[], busy?: boolean, onsubmit: (body: { source?: string, from: string, to: string, reason: string }) => void, onclose: () => void }} */
  let { open, sources, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let source = $state('');
  let from = $state('');
  let to = $state('');
  let reason = $state('');
  const local = (/** @type {Date} */ d) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  $effect(() => {
    if (!open) return;
    untrack(() => { const now = new Date(); now.setMinutes(0, 0, 0); source = ''; reason = ''; to = local(now); from = local(new Date(now.getTime() - 7 * 86_400_000)); });
  });
  const rangeOk = $derived(Boolean(from && to) && new Date(to) > new Date(from));
  const valid = $derived(rangeOk && reason.trim().length > 0 && /^([A-Za-z0-9_-]{1,64})?$/.test(source.trim()));
  function submit() {
    onsubmit({ ...(source.trim() ? { source: source.trim() } : {}), from: new Date(from).toISOString(), to: new Date(to).toISOString(), reason: reason.trim() });
  }
</script>

<Dialog help={t('help.dialog.auditHold')} {open} {failure} title={t('ev.holdCreate')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (valid) submit(); }}>
    <div class="field"><FieldLabel for="hold-source" help={t('help.audit.holdSource')}>{t('ev.source')}</FieldLabel>
      <input id="hold-source" class="input" list="hold-sources" bind:value={source} maxlength="64" placeholder={t('ev.holdAllSources')} pattern="[A-Za-z0-9_\-]*" autocomplete="off" />
      <datalist id="hold-sources">{#each sources as s (s)}<option value={s}></option>{/each}</datalist></div>
    <div class="field"><FieldLabel for="hold-from" help={t('help.audit.holdFrom')}>{t('ev.from')}</FieldLabel><input id="hold-from" class="input" type="datetime-local" required bind:value={from} /></div>
    <div class="field"><FieldLabel for="hold-to" help={t('help.audit.holdTo')}>{t('ev.to')}</FieldLabel><input id="hold-to" class="input" type="datetime-local" required bind:value={to} aria-invalid={from && to && !rangeOk ? 'true' : undefined} />{#if from && to && !rangeOk}<span class="error">{t('ev.holdRangeInvalid')}</span>{/if}</div>
    <div class="field"><FieldLabel for="hold-reason" help={t('help.audit.holdReason')}>{t('ev.holdReason')}</FieldLabel><textarea id="hold-reason" class="input" rows="3" maxlength="500" required bind:value={reason}></textarea></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}<button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{t('ev.holdCreate')}</button>{/snippet}
</Dialog>
