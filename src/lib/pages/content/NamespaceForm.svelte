<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create (name + default locale + description) or edit (description, default locale) dialog. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let name = $state('');
  let defaultLocale = $state('');
  let description = $state('');
  /** The namespace as it was when the dialog opened; a later reload changes neither the fields nor what is sent. @type {any} */
  let before = $state.raw(null);
  $effect(() => { if (!open) return; untrack(() => { before = $state.snapshot(initial); name = before?.name ?? ''; defaultLocale = before?.defaultLocale ?? 'en'; description = before?.description ?? ''; }); });
  const locales = $derived(/** @type {string[]} */ ((initial?.locales ?? []).map((/** @type {any} */ l) => l.locale)));
  function submit() {
    if (!initial) { onsubmit({ name: name.trim(), defaultLocale: defaultLocale.trim(), ...(description.trim() ? { description: description.trim() } : {}) }); return; }
    /** @type {Record<string, unknown>} */ const patch = {};
    if (description.trim() !== before.description) patch.description = description.trim();
    if (defaultLocale !== before.defaultLocale) patch.defaultLocale = defaultLocale;
    onsubmit(patch);
  }
</script>

<Dialog help={t('help.dialog.ctNamespace')} {open} {failure} title={initial ? t('ct.edit') : t('ct.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}
      <div class="field"><FieldLabel for="cn-name" help={t('help.ct.name')}>{t('ct.name')}</FieldLabel><input id="cn-name" class="input mono" bind:value={name} required pattern={'[a-z][a-z0-9\\-]{0,63}'} placeholder="web" /><span class="hint">{t('ct.nameHint')}</span></div>
      <div class="field"><FieldLabel for="cn-locale" help={t('help.ct.defaultLocale')}>{t('ct.defaultLocale')}</FieldLabel><input id="cn-locale" class="input mono" bind:value={defaultLocale} required maxlength="35" placeholder="en" /><span class="hint">{t('ct.defaultLocaleHint')}</span></div>
    {:else}
      <div class="field"><FieldLabel for="cn-default" help={t('help.ct.defaultLocaleEdit')}>{t('ct.defaultLocale')}</FieldLabel><select id="cn-default" class="select" bind:value={defaultLocale}>{#each locales as l (l)}<option value={l}>{l}</option>{/each}</select><span class="hint">{t('ct.defaultLocaleHint')}</span></div>
    {/if}
    <div class="field"><FieldLabel for="cn-desc" help={t('help.ct.description')}>{t('ct.description')}</FieldLabel><input id="cn-desc" class="input" bind:value={description} maxlength="500" /></div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || (!initial && (!name.trim() || !defaultLocale.trim()))}>{initial ? t('common.save') : t('ct.create')}</button>
  {/snippet}
</Dialog>
