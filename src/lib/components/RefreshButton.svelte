<script>
  /**
   * A page's own refresh action for the app bar: the icon alone in the bar, with its name beside it
   * among the stacked controls of the narrow screen's menu.
   */
  import Icon from './Icon.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ onclick: () => void, disabled?: boolean }} */
  let { onclick, disabled = false } = $props();
</script>

<button class="btn icon" {onclick} {disabled} aria-label={t('common.refresh')} title={t('common.refresh')}><Icon name="refresh" size={16} /><span class="menu-only">{t('common.refresh')}</span></button>
