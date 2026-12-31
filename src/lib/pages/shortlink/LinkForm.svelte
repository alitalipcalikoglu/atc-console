<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Create/edit dialog body shared by the list and detail pages. Emits a plain create/patch object:
   * a create carries every field; an edit carries only what changed, so saving a note never re-checks
   * the targets or touches the domain. The password is write-only: an edit offers keep, set or remove.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import LinkSettingsFields from './LinkSettingsFields.svelte';
  import { LinkSettings } from '#lib/client/link-settings.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sid: string, title: string, submitLabel: string, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, sid, title, submitLabel, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let url = $state('');
  let slug = $state('');
  let v = $state(LinkSettings.from());
  let dateError = $state('');
  /** The link as it was when the dialog opened: an edit is measured against this. @type {any} */
  let before = $state.raw(null);
  $effect(() => {
    if (!open) return;
    untrack(() => { before = $state.snapshot(initial); url = before?.url ?? ''; slug = before?.code ?? ''; v = LinkSettings.from(before); dateError = ''; });
  });
  const valid = $derived(url.trim() !== '' && !LinkSettings.problems(v).any);
  function submit() {
    const built = LinkSettings.toBody(v, before);
    if ('error' in built) { dateError = t('sl.invalidDate'); return; }
    const body = { ...(url.trim() === before?.url ? {} : { url: url.trim() }), ...built.body };
    if (!initial && slug.trim()) body.slug = slug.trim();
    onsubmit(body);
  }
</script>

<Dialog help={t('help.dialog.slLink')} {open} {failure} {title} {onclose} wide>
  {#if !initial}<p class="small muted lead">{t('sl.createDesc')}</p>{/if}
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="field"><FieldLabel for="lf-url" help={t('help.sl.url')}>{t('sl.url')}</FieldLabel><input id="lf-url" class="input" type="url" placeholder="https://" bind:value={url} required /></div>
    {#if !initial}<div class="field"><FieldLabel for="lf-slug" help={t('help.sl.slug')}>{t('sl.slug')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-slug" class="input mono" bind:value={slug} pattern={'[A-Za-z0-9][A-Za-z0-9_\\-]{2,63}'} /><span class="hint">{t('sl.slugHint')}</span></div>{/if}
    <LinkSettingsFields bind:v {sid} p="lf" {initial} {dateError} />
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{submitLabel}</button>
  {/snippet}
</Dialog>
