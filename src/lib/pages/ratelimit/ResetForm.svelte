<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Forget the counters of several subjects, or of every subject of the policy. This form only collects
   * the choice; the page asks for the danger confirmation before anything is sent.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  const MAX = 500;
  const EXAMPLE = 'key_7f3a\n203.0.113.9';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, onsubmit: (body: { subjects: string[] } | { all: true }) => void, onclose: () => void }} */
  let { open, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let mode = $state('subjects');
  let text = $state('');
  $effect(() => { if (open) untrack(() => { mode = 'subjects'; text = ''; }); });
  const subjects = $derived([...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))]);
  const tooLong = $derived(subjects.some((s) => s.length > 200));
  const valid = $derived(mode === 'all' || (subjects.length > 0 && subjects.length <= MAX && !tooLong));
  function submit() { if (valid) onsubmit(mode === 'all' ? { all: true } : { subjects }); }
</script>

<Dialog help={t('help.dialog.rlReset')} {open} {failure} title={t('rl.resetMany')} {onclose}>
  <p class="small muted lead">{t('rl.resetManyDesc')}</p>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="seg" role="group" aria-label={t('rl.resetMany')}>
      <button type="button" aria-pressed={mode === 'subjects'} onclick={() => { mode = 'subjects'; }}>{t('rl.resetSubjects')}</button>
      <button type="button" aria-pressed={mode === 'all'} onclick={() => { mode = 'all'; }}>{t('rl.resetAll')}</button>
    </div>
    {#if mode === 'subjects'}
      <div class="field">
        <FieldLabel for="rf-subjects" help={t('help.rl.resetSubjects')}>{t('rl.resetSubjectsLabel')}</FieldLabel>
        <textarea id="rf-subjects" class="textarea mono" rows="6" bind:value={text} required placeholder={EXAMPLE}></textarea>
        {#if subjects.length > MAX}<span class="error">{t('rl.resetTooMany', { n: MAX })}</span>
        {:else if tooLong}<span class="error">{t('rl.resetTooLong')}</span>
        {:else}<span class="hint">{t('rl.resetCount', { n: subjects.length, max: MAX })}</span>{/if}
      </div>
    {:else}
      <p class="small danger-text">{t('rl.resetAllDesc')}</p>
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose}>{t('common.cancel')}</button>
    <button class="btn danger solid" onclick={() => formEl?.requestSubmit()} disabled={!valid}>{t('common.continue')}</button>
  {/snippet}
</Dialog>
