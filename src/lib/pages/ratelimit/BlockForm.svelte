<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Block one subject on a policy: reason and optional expiry. A block refuses the subject's checks until it is lifted or expires; blocking a subject already blocked replaces reason and expiry. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, subject?: string, initial?: any, busy?: boolean, onsubmit: (body: { subject: string, reason: string, expiresAt: string|null }) => void, onclose: () => void }} */
  let { open, subject = '', initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let subj = $state('');
  let reason = $state('');
  let expiresAt = $state('');
  /** The stored expiry and how the field showed it: left alone, the exact time is sent back (the field has no seconds). */
  let stored = { field: '', iso: /** @type {string|null} */ (null) };
  $effect(() => {
    if (!open) return;
    untrack(() => {
      subj = initial?.subject ?? subject; reason = initial?.reason ?? ''; expiresAt = Fmt.localInput(initial?.expiresAt);
      stored = { field: expiresAt, iso: initial?.expiresAt ?? null };
    });
  });
  const expiryOk = $derived(!expiresAt || Date.parse(expiresAt) > Date.now());
  const valid = $derived(subj.trim().length > 0 && subj.trim().length <= 200 && expiryOk);
  function submit() { if (valid) onsubmit({ subject: subj.trim(), reason: reason.trim(), expiresAt: expiresAt === stored.field ? stored.iso : expiresAt ? new Date(expiresAt).toISOString() : null }); }
</script>

<Dialog help={t('help.dialog.rlBlock')} {open} {failure} title={initial ? t('rl.editBlock') : t('rl.addBlock')} {onclose}>
  <p class="small muted lead">{t('rl.blockDesc')}</p>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="field"><FieldLabel for="bf-subject" help={t('help.rl.subject')}>{t('rl.subject')}</FieldLabel><input id="bf-subject" class="input mono" bind:value={subj} maxlength="200" required disabled={Boolean(initial)} placeholder="key_7f3a" /><span class="hint">{t('rl.subjectHint')}</span></div>
    <div class="field"><FieldLabel for="bf-reason" help={t('help.rl.blockReason')}>{t('rl.blockReason')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="bf-reason" class="input" bind:value={reason} maxlength="500" /></div>
    <div class="field"><FieldLabel for="bf-exp" help={t('help.rl.blockExpires')}>{t('rl.expiresAt')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="bf-exp" class="input" type="datetime-local" bind:value={expiresAt} />{#if !expiryOk}<span class="error">{t('rl.expiryPast')}</span>{:else}<span class="hint">{t('rl.blockExpiresHint')}</span>{/if}</div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn danger solid" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{t('rl.addBlock')}</button>
  {/snippet}
</Dialog>
