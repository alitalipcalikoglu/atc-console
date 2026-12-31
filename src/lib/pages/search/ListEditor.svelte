<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Edit one index list as text: synonym groups (one group per line, entries comma-separated) or
   * stop-words (one word each). Saving replaces the whole list at the service; the caller confirms.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { SearchTools } from '#lib/client/search-tools.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, kind: 'synonyms'|'stopwords', initial: any[], busy?: boolean, onsubmit: (list: any[]) => void, onclose: () => void }} */
  let { open, kind, initial, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let text = $state('');
  $effect(() => { if (open) untrack(() => { text = kind === 'synonyms' ? SearchTools.groupsText(initial) : SearchTools.wordsText(initial); }); });
  const list = $derived(kind === 'synonyms' ? SearchTools.parseGroups(text) : SearchTools.parseWords(text));
  const problem = $derived(kind === 'synonyms' ? SearchTools.groupsProblem(list) : SearchTools.wordsProblem(list));
  const changed = $derived(!SearchTools.same(list, initial));
</script>

<Dialog help={kind === 'synonyms' ? t('help.dialog.seSynonyms') : t('help.dialog.seStopwords')} {open} {failure} title={t(kind === 'synonyms' ? 'se.synonyms' : 'se.stopwords')} {onclose} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (!problem && changed) onsubmit(list); }}>
    <p class="small muted">{t(kind === 'synonyms' ? 'se.synonymsDesc' : 'se.stopwordsDesc')}</p>
    <div class="field">
      <FieldLabel for="se-list" help={kind === 'synonyms' ? t('help.se.synonyms') : t('help.se.stopwords')}>{t(kind === 'synonyms' ? 'se.synonymGroups' : 'se.stopwordList')}</FieldLabel>
      <textarea id="se-list" class="textarea mono" rows="12" bind:value={text} spellcheck="false" aria-invalid={problem ? 'true' : undefined} placeholder={kind === 'synonyms' ? 'tv, televizyon, smart tv\nkot, jean, denim' : 've\nile\niçin'}></textarea>
      <span class="hint">{t(kind === 'synonyms' ? 'se.synonymsCount' : 'se.stopwordsCount', { n: list.length })}</span>
      {#if problem}<span class="error">{t(problem.key, { n: problem.n })}</span>{/if}
    </div>
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || Boolean(problem) || !changed}>{t('common.save')}</button>
  {/snippet}
</Dialog>
