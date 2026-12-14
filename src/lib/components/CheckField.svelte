<script>
  /**
   * A labelled checkbox with its HelpTip on the checkbox line (never inside the label, so tapping the "?"
   * does not toggle the box) and an optional hint line underneath, aligned with the label text.
   */
  import HelpTip from './HelpTip.svelte';
  /** @type {{ id: string, checked?: boolean, help: string, hint?: string, disabled?: boolean, children: import('svelte').Snippet }} */
  let { id, checked = $bindable(false), help, hint = '', disabled = false, children } = $props();
</script>

<div class="check-field">
  <span class="line"><label class="checkbox small" for={id}><input {id} type="checkbox" bind:checked {disabled} /> <span>{@render children()}</span></label><HelpTip text={help} for={id} /></span>
  {#if hint}<span class="hint">{hint}</span>{/if}
</div>

<style>
  .check-field { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .line { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .line label { min-width: 0; }
  .hint { padding-left: 24px; font-size: .8rem; color: var(--text-3); }
</style>
