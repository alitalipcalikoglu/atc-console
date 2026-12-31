<script>
  /** Under a field whose stored value changed while it was being edited: what is stored now, and a way to take it. */
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ value?: string, ontake: () => void }} */
  let { value, ontake } = $props();
</script>

<div class="changed row wrap tight xs" role="status">
  <span class="text">{t('common.changedElsewhere')}{#if value !== undefined}<q class="stored">{value}</q>{/if}</span>
  <button type="button" class="btn sm" onclick={ontake}>{t('common.useStored')}</button>
</div>

<style>
  .changed { color: var(--warn); align-items: center; margin-top: 4px; min-width: 0; }
  .text { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
  .stored { margin-left: .35em; }
</style>
