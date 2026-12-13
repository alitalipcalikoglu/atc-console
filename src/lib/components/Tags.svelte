<script>
  /**
   * A set of tags as chips. Read-only without `bind:tags` writes: `onpick` makes a chip a filter
   * button. Editable with an `id`: Enter or comma adds the typed tag, Backspace on an empty field or
   * the chip's x removes one. Tags follow media's shape (1-40 characters, no commas), are trimmed and
   * de-duplicated; at most 20.
   */
  import Icon from './Icon.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ tags: string[], id?: string, onchange?: () => void, onpick?: (tag: string) => void }} */
  let { tags = $bindable([]), id, onchange, onpick } = $props();
  const MAX = 20;
  const RE = /^[^\s,\p{C}][^,\p{C}]{0,39}$/u;
  let draft = $state('');
  const editable = $derived(id !== undefined);
  function add() {
    const value = draft.trim();
    draft = '';
    if (!value || !RE.test(value) || tags.includes(value) || tags.length >= MAX) return;
    tags = [...tags, value];
    onchange?.();
  }
  /** @param {string} tag */
  function remove(tag) { tags = tags.filter((x) => x !== tag); onchange?.(); }
  /** @param {KeyboardEvent} e */
  function key(e) {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
    else if (e.key === 'Backspace' && !draft && tags.length) remove(tags[tags.length - 1]);
  }
</script>

<div class="tags {editable ? 'editable' : ''}">
  {#each tags as tag (tag)}
    {#if editable}<span class="badge plain">{tag}<button type="button" class="x" onclick={() => remove(tag)} aria-label={t('common.remove')} title={t('common.remove')}><Icon name="x" size={12} /></button></span>
    {:else if onpick}<button type="button" class="badge plain pick" onclick={(e) => { e.stopPropagation(); onpick(tag); }}>{tag}</button>
    {:else}<span class="badge plain">{tag}</span>{/if}
  {/each}
  {#if editable && tags.length < MAX}<input {id} class="input" type="text" bind:value={draft} onkeydown={key} onblur={add} placeholder={t('media.addTag')} aria-label={t('media.addTag')} maxlength="40" />{/if}
</div>

<style>
  .tags { display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center; max-width: 100%; min-width: 0; }
  .tags .badge::before { display: none; }
  .tags .badge { gap: 2px; padding-right: 6px; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  .tags .badge.pick { cursor: pointer; border: 0; font: inherit; font-size: .75rem; font-weight: 600; }
  .tags .badge.pick:hover { color: var(--text); }
  .tags .x { display: inline-grid; place-items: center; border: 0; background: transparent; color: inherit; cursor: pointer; padding: 2px; margin-left: 2px; border-radius: 50%; min-width: 0; min-height: 0; }
  .tags .x:hover { background: var(--surface); }
  .tags input { width: 140px; flex: 0 1 140px; }
</style>
