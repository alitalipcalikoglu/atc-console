<script>
  /** On/off control with an accessible label; `busy` blocks clicks while a request runs. */
  /** @type {{ checked: boolean, onchange: (next: boolean) => void, label: string, disabled?: boolean, busy?: boolean, size?: 'sm'|'md' }} */
  let { checked, onchange, label, disabled = false, busy = false, size = 'md' } = $props();
</script>

<button type="button" class="switch {size}" role="switch" aria-checked={checked} aria-label={label} title={label} disabled={disabled || busy} onclick={() => onchange(!checked)}>
  <span class="knob"></span>
</button>

<style>
  /* The button is a full 36 px tall tap target; the visible track is drawn by ::before inside it. */
  .switch { position: relative; width: 44px; height: 36px; border: 0; padding: 0; background: transparent; cursor: pointer; flex: none; }
  .switch::before { content: ""; position: absolute; left: 2px; top: 7px; width: 40px; height: 22px; border-radius: 999px; background: var(--border-strong); transition: background .15s; }
  .switch.sm { width: 36px; }
  .switch.sm::before { top: 9px; width: 32px; height: 18px; }
  .switch[aria-checked="true"]::before { background: var(--ok); }
  .switch:disabled { opacity: .55; cursor: not-allowed; }
  .switch:focus-visible { outline: none; }
  .switch:focus-visible::before { box-shadow: var(--focus); }
  .knob { position: absolute; top: 9px; left: 4px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .switch.sm .knob { top: 11px; width: 14px; height: 14px; }
  .switch[aria-checked="true"] .knob { transform: translateX(18px); }
  .switch.sm[aria-checked="true"] .knob { transform: translateX(14px); }
</style>
