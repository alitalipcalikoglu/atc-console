<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create or edit a place collection. Editing sends only the description when it changed. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let name = $state('');
  let description = $state('');
  /** The collection's description when the dialog opened: only a change from that is sent. */
  let before = '';
  $effect(() => { if (open) untrack(() => { name = initial?.name ?? ''; before = initial?.description ?? ''; description = before; }); });
  const valid = $derived(Boolean(initial || /^[a-z0-9]+([.\-_][a-z0-9]+)*$/.test(name.trim())));
  function submit() {
    if (!valid) return;
    if (!initial) return onsubmit({ name: name.trim(), description: description.trim() });
    onsubmit(description.trim() === before ? {} : { description: description.trim() });
  }
</script>

<Dialog help={t('help.dialog.geoCollection')} {open} {failure} title={initial ? t('ge.editCollection') : t('ge.createCollection')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}<div class="field"><FieldLabel for="cf-name" help={t('help.ge.name')}>{t('ge.name')}</FieldLabel><input id="cf-name" class="input mono" bind:value={name} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="branches" /><span class="hint">{t('ge.nameHint')}</span></div>{/if}
    <div class="field"><FieldLabel for="cf-desc" help={t('help.ge.description')}>{t('ge.description')}</FieldLabel><input id="cf-desc" class="input" bind:value={description} maxlength="500" /></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('ge.createCollection')}</button>
  {/snippet}
</Dialog>
