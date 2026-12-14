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
  <input id="se-fb-key" data-help-group="se-fb" class="input mono fb-key" bind:value={key} maxlength="64" placeholder="price" aria-label={t('se.filterKey')} />
  <select id="se-fb-op" data-help-group="se-fb" class="select fb-op" bind:value={op} aria-label={t('se.filterOp')}>{#each SearchTools.OPS as o (o)}<option value={o}>{t(`se.op.${o}`)}</option>{/each}</select>
  <input id="se-fb-a" data-help-group="se-fb" class="input fb-val" inputmode={op === 'eq' ? 'text' : 'decimal'} bind:value={a} maxlength="200" placeholder={op === 'between' ? t('se.from') : t('se.value')} aria-label={t('se.value')} />
  {#if op === 'between'}<input id="se-fb-b" data-help-group="se-fb" class="input fb-val" inputmode="decimal" bind:value={b} maxlength="200" placeholder={t('se.to')} aria-label={t('se.to')} />{/if}
  <span class="fb-act"><button type="submit" class="btn sm" disabled={!value || !keyOk}><Icon name="plus" size={14} /> {t('se.addFilter')}</button><HelpTip text={t('help.se.filterRow')} for="se-fb" /></span>
</form>

<style>
  .fb { gap: 8px; align-items: center; }
  .fb-key, .fb-val { flex: 1 1 110px; width: auto; min-width: 0; max-width: 200px; }
  .fb-op { flex: 0 1 auto; width: auto; }
  .fb-act { display: inline-flex; align-items: center; gap: 2px; }
</style>
