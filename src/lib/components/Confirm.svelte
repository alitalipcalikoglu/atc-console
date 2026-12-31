<script>
  /**
   * Confirmation for consequential actions. `danger` colours the action; `irreversible` (defaults
   * to `danger`) adds the "cannot be undone" note, so a reversible but risky action (disable) can
   * be red without claiming permanence. Deletes may demand a typed word, and `reasonLabel` demands
   * a written reason that `onconfirm` receives.
   */
  import Dialog from './Dialog.svelte';
  import FieldLabel from './FieldLabel.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, title: string, message: string, confirmLabel?: string, danger?: boolean, irreversible?: boolean, typeWord?: string, reasonLabel?: string, reasonHelp?: string, busy?: boolean, failure?: import('#lib/client/dialog-error.svelte.js').DialogError, onconfirm: (reason?: string) => void, oncancel: () => void }} With a `failure`, a refused action is shown here and the dialog stays open. */
  let { open, title, message, confirmLabel, danger = false, irreversible = danger, typeWord, reasonLabel, reasonHelp, busy = false, failure, onconfirm, oncancel } = $props();
  let typed = $state('');
  let reason = $state('');
  $effect(() => { if (open) { typed = ''; reason = ''; } });
  const ready = $derived((!typeWord || typed.trim() === typeWord) && (!reasonLabel || Boolean(reason.trim())));
</script>

<Dialog {open} {title} {failure} onclose={oncancel}>
  <p>{message}</p>
  {#if irreversible}<p class="small danger-text follows close">{t('confirm.irreversible')}</p>{/if}
  {#if reasonLabel}
    <div class="field follows">
      <FieldLabel for="confirm-reason" help={reasonHelp}>{reasonLabel}</FieldLabel>
      <textarea id="confirm-reason" class="textarea" rows="3" maxlength="500" required bind:value={reason}></textarea>
    </div>
  {/if}
  {#if typeWord}
    <div class="field follows">
      <FieldLabel for="confirm-word" help={t('help.confirm.typeWord')}>{t('common.typeToConfirm', { word: typeWord })}</FieldLabel>
      <input id="confirm-word" class="input mono" bind:value={typed} autocomplete="off" />
    </div>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={oncancel} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn {danger ? 'danger solid' : 'primary'}" onclick={() => onconfirm(reasonLabel ? reason.trim() : undefined)} disabled={!ready || busy}>{confirmLabel ?? t('common.confirm')}</button>
  {/snippet}
</Dialog>
