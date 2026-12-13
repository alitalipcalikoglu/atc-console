<script>
  /**
   * A table row that opens something. One cell (`primary`) holds a real link (`href`) or a button
   * (`onopen`), so the row is reachable with the keyboard, can be opened in a new tab and is announced
   * as a link; clicking anywhere else on the row opens the same target as a convenience. `lead` cells
   * come before the primary cell (a thumbnail, a status badge), `aside` sits next to the link in the
   * primary cell (a copy button). Controls inside any cell keep working on their own.
   */
  import { goto } from '$app/navigation';
  /** @type {{ href?: string, onopen?: () => void, primary: import('svelte').Snippet, children: import('svelte').Snippet, lead?: import('svelte').Snippet, aside?: import('svelte').Snippet, primaryClass?: string, primaryStyle?: string }} */
  let { href, onopen, primary, children, lead, aside, primaryClass = '', primaryStyle = '' } = $props();
  function open() {
    if (href) void goto(href);
    else onopen?.();
  }
  /** @param {MouseEvent} e */
  function rowClick(e) {
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.closest('a, button, input, select, textarea, label, [role="presentation"]')) return;
    if (window.getSelection()?.toString()) return;
    open();
  }
</script>

<tr class="clickable" onclick={rowClick}>
  {#if lead}{@render lead()}{/if}
  <td class={['primary-cell', primaryClass]} style={primaryStyle}>
    {#if href}
      <a class="row-link" {href}>{@render primary()}</a>
    {:else}
      <button type="button" class="row-link" onclick={open}>{@render primary()}</button>
    {/if}
    {#if aside}{@render aside()}{/if}
  </td>
  {@render children()}
</tr>

<style>
  .primary-cell:has(> :nth-child(2)) { display: flex; align-items: center; gap: 4px; }
  .row-link { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; min-width: 0; max-width: 100%; min-height: 36px; margin: -8px 0; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
  .row-link:hover { text-decoration: none; color: inherit; }
  .row-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--radius-sm); }
  .row-link > :global(.truncate) { max-width: 100%; }
</style>
