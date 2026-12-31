<script>
  /** Under the source picker of an export: which sources hold personal data, and what that asks for. */
  import { ExportSources } from '#lib/client/export-sources.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ sources: any[] }} */
  let { sources } = $props();
  const names = $derived(ExportSources.personalNames(sources));
</script>

{#if names.length}<span class="hint">{t('ex.personalSources', { names: names.join(', ') })}</span>{/if}
