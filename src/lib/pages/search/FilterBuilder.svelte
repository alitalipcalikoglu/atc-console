<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** One filter row: attribute key, operator (numeric range or equality) and value; adds `gte:10`-style values to the search filters. */
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { SearchTools } from '#lib/client/search-tools.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ onadd: (key: string, value: string) => void }} */
  let { onadd } = $props();
  let key = $state('');
  let op = $state('gte');
  let a = $state('');
  let b = $state('');
  const value = $derived(SearchTools.filterValue(op, a, b));
  const keyOk = $derived(/^[A-Za-z0-9_.-]{1,64}$/.test(key.trim()));
  function add() {
    if (!value || !keyOk) return;
    onadd(key.trim(), value);
    a = ''; b = '';
  }
</script>

<form {@attach FormValidation.attach} class="row wrap fb" onsubmit={(e) => { e.preventDefault(); add(); }}>
  <input id="se-fb-key" class="input mono fb-key" bind:value={key} maxlength="64" placeholder="price" aria-label={t('se.filterKey')} /><HelpTip text={t('help.se.filterKey')} for="se-fb-key" />
  <select id="se-fb-op" class="select fb-op" bind:value={op} aria-label={t('se.filterOp')}>{#each SearchTools.OPS as o (o)}<option value={o}>{t(`se.op.${o}`)}</option>{/each}</select><HelpTip text={t('help.se.filterOp')} for="se-fb-op" />
  <input id="se-fb-a" class="input fb-val" inputmode={op === 'eq' ? 'text' : 'decimal'} bind:value={a} maxlength="200" placeholder={op === 'between' ? t('se.from') : t('se.value')} aria-label={t('se.value')} />
  {#if op === 'between'}<input id="se-fb-b" data-help-group="se-fb-a" class="input fb-val" inputmode="decimal" bind:value={b} maxlength="200" placeholder={t('se.to')} aria-label={t('se.to')} />{/if}<HelpTip text={t('help.se.filterValue')} for="se-fb-a" />
  <button type="submit" class="btn sm" disabled={!value || !keyOk}><Icon name="plus" size={14} /> {t('se.addFilter')}</button>
</form>

<style>
  .fb { gap: 8px; align-items: center; }
  .fb-key { width: 130px; }
  .fb-op { width: auto; }
  .fb-val { width: 110px; }
</style>
