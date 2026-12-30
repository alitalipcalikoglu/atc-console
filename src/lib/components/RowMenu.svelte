<script>
  /**
   * Compact actions behind one "⋯" button opening a small menu: either `items` (label, icon, run) or,
   * for the app bar on narrow screens, the caller's own controls as `children`, stacked. Closes on
   * outside click, Escape, or after choosing an item. Items may be marked `danger` or `disabled`.
   * Among the stacked controls of another menu it lists its items there, instead of a second "⋯" whose
   * menu would open beside the first one and leave a narrow screen.
   */
  import { getContext, setContext, untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  import { layers } from '#lib/client/layers.js';
  /** @type {{ items?: { label: string, icon?: string, danger?: boolean, disabled?: boolean, run: () => void }[], label?: string, children?: import('svelte').Snippet }} */
  let { items = [], label = t('common.actions'), children } = $props();
  const STACKED = 'row-menu-stacked';
  const stacked = getContext(STACKED) === true;
  setContext(STACKED, true);
  let open = $state(false);
  /** @type {HTMLDivElement|undefined} */
  let root = $state();
  /** @type {HTMLButtonElement|undefined} */
  let trigger = $state();
  function toggle() { open = !open; }
  /**
   * Fixed positioning escapes overflow-clipping table wrappers. The menu opens below its button, or
   * above it when there is no room, and at the top when it fits neither side: a fixed menu that leaves
   * the screen cannot be scrolled to, since scrolling closes it. Placed once, when it is shown.
   * @param {HTMLElement} node
   */
  function place(node) {
    untrack(() => {
      if (!trigger) return;
      const r = trigger.getBoundingClientRect();
      // Measured against the right margin first, where nothing squeezes it; then moved under its button, never past the left edge.
      node.style.right = '8px';
      node.style.right = `${Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 8 - node.offsetWidth))}px`;
      const below = r.bottom + 4;
      node.style.top = `${below + node.offsetHeight <= window.innerHeight - 8 ? below : Math.max(8, r.top - 4 - node.offsetHeight)}px`;
    });
  }
  /**
   * A control inside the menu (an item, or one of the caller's own buttons or links) closes it once used.
   * Focus goes back to the "⋯" button before the control acts, so a dialog it opens returns there:
   * the control itself is gone by then.
   * @param {HTMLElement} node
   */
  function closeAfterChoice(node) {
    /** @param {Event} e */
    const control = (e) => /** @type {HTMLElement} */ (e.target).closest('button, a');
    /** @param {Event} e */
    const leave = (e) => { if (control(e)) trigger?.focus(); };
    /** @param {Event} e */
    const chosen = (e) => { if (control(e)) open = false; };
    node.addEventListener('click', leave, true);
    node.addEventListener('click', chosen);
    return () => { node.removeEventListener('click', leave, true); node.removeEventListener('click', chosen); };
  }
  $effect(() => {
    if (!open) return;
    /** @param {MouseEvent} e */
    const away = (e) => { if (root && !root.contains(/** @type {Node} */ (e.target))) open = false; };
    const layer = layers.open({ keydown: (e) => { if (e.key === 'Escape') { trigger?.focus(); open = false; } } });
    const close = () => { open = false; };
    document.addEventListener('click', away, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { layer.close(); document.removeEventListener('click', away, true); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  });
</script>

{#snippet choices()}
  {#each items as item (item.label)}
    <button role="menuitem" class="item {item.danger ? 'danger' : ''}" disabled={item.disabled} onclick={() => { open = false; item.run(); }}>
      {#if item.icon}<Icon name={item.icon} size={14} />{/if}<span>{item.label}</span>
    </button>
  {/each}
{/snippet}

{#if stacked}{@render choices()}
{:else}
<div class="menu" bind:this={root}>
  <button class="btn ghost icon sm" bind:this={trigger} aria-haspopup="menu" aria-expanded={open} aria-label={label} onclick={toggle}><Icon name="more" size={16} /></button>
  {#if open}
    <div class={['pop', { controls: Boolean(children) }]} role="menu" {@attach place} {@attach closeAfterChoice}>
      {@render choices()}
      {#if children}{@render children()}{/if}
    </div>
  {/if}
</div>
{/if}

<style>
  .menu { position: relative; display: inline-block; }
  .pop { position: fixed; z-index: 40; min-width: 200px; padding: 4px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow-lg); animation: pop .12s; max-height: calc(100dvh - 16px); overflow-y: auto; }
  @keyframes pop { from { transform: translateY(-4px); opacity: 0; } }
  .item { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 8px 10px; border: 0; background: transparent; border-radius: var(--radius-sm); text-align: left; cursor: pointer; font-size: .9rem; color: var(--text); }
  .item:hover, .item:focus-visible { background: var(--surface-2); }
  .item.danger { color: var(--danger); }
  .item:disabled { opacity: .5; cursor: not-allowed; }
  /* The app bar's own controls, stacked: every action keeps its label on one line; a control and its help tip share a line. */
  .pop.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .pop.controls :global(.btn) { flex: 1 1 100%; justify-content: flex-start; }
  .pop.controls :global(.btn.icon) { width: 100%; padding: 0 10px; }
  .pop.controls :global(.poll) { flex: 1 1 auto; }
  .pop.controls :global(.helptip) { flex: none; }
  .pop.controls :global(.seg .menu-only) { margin-left: 6px; }
  .pop.controls :global(.hide-m), .pop.controls :global(.menu-only) { display: inline !important; }
</style>
