<script>
  /**
   * Modal dialog. Closes on Escape and backdrop click. Focus is moved into the dialog when it opens,
   * stays inside it while it is open (Tab and Shift+Tab wrap) and returns to the element that opened
   * it when it closes. The page behind it does not scroll. Of several open dialogs only the newest one
   * answers the keyboard and lies on top. With a `failure`, a refused save is shown above the buttons;
   * the next attempt clears it.
   */
  import { untrack } from 'svelte';
  import HelpTip from './HelpTip.svelte';
  import Icon from './Icon.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  import { layers } from '#lib/client/layers.js';
  import { ErrorText } from '#lib/client/error-text.js';
  /** @type {{ open: boolean, title: string, help?: string, onclose: () => void, children: import('svelte').Snippet, footer?: import('svelte').Snippet, wide?: boolean, failure?: import('#lib/client/dialog-error.svelte.js').DialogError }} `help` explains what the dialog is for (a HelpTip next to the title). */
  let { open, title, help, onclose, children, footer, wide = false, failure } = $props();
  $effect(() => {
    if (!open || !failure) return;
    const current = failure;
    return untrack(() => current.watch());
  });
  const titleId = $props.id();
  /** @type {HTMLDivElement|undefined} */
  let box = $state();
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  $effect(() => {
    if (!open || !box) return;
    const opener = /** @type {HTMLElement|null} */ (document.activeElement);
    const first = /** @type {HTMLElement|null} */ (box.querySelector('input, select, textarea, button:not([data-close]):not(.helptip-btn)'));
    (first ?? box).focus();
    const layer = layers.open({ keydown: onkey, modal: true });
    // Dialogs stand in the page in the order they are written, not the order they were opened.
    if (box.parentElement) box.parentElement.style.zIndex = String(Math.min(59, 49 + layer.order));
    return () => {
      // A dialog above this one keeps the focus.
      if (layer.close() && opener && document.contains(opener)) opener.focus();
    };
  });
  /** @param {KeyboardEvent} e */
  function onkey(e) {
    if (e.key === 'Escape') { e.preventDefault(); onclose(); return; }
    if (e.key !== 'Tab' || !box) return;
    const items = /** @type {HTMLElement[]} */ ([...box.querySelectorAll(FOCUSABLE)]).filter((el) => el.offsetParent !== null);
    if (!items.length) { e.preventDefault(); box.focus(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !box.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !box.contains(active))) { e.preventDefault(); first.focus(); }
  }
</script>

{#if open}
  <div class="backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
    <div class={['dialog', { wide }]} role="dialog" aria-modal="true" aria-labelledby={titleId} tabindex="-1" bind:this={box} onsubmitcapture={() => failure?.clear()}>
      <div class="dialog-head row">
        <h2 id={titleId} class="grow">{title}{#if help}<HelpTip text={help} />{/if}</h2>
        <button class="btn ghost icon sm" data-close onclick={onclose} aria-label={t('common.close')} title={t('common.close')}><Icon name="x" size={18} /></button>
      </div>
      <div class="dialog-body">{@render children()}</div>
      {#if failure?.error}<div class="dialog-error" role="alert" {@attach (el) => el.scrollIntoView({ block: 'nearest' })}><Icon name="alert" size={18} /><p>{ErrorText.describe(failure.error, t('common.error'))}</p></div>{/if}
      {#if footer}<div class="dialog-foot" role="presentation" onclickcapture={() => failure?.clear()}>{@render footer()}</div>{/if}
    </div>
  </div>
{/if}

<style>
  .dialog.wide { width: min(760px, 100%); }
</style>
