<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Places across the collections whose name starts with what was typed (accents and case ignored). */
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { api } from '#lib/client/api.js';
  import { t } from '#lib/client/i18n.svelte.js';
  const PAGE = 20;
  /** @type {{ sid: string }} */
  let { sid } = $props();
  let q = $state('');
  let collection = $state('');
  /** The query that produced `items`, so Load more continues it even while the field is edited. */
  let asked = $state({ q: '', collection: '' });
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let next = $state(null);
  let searched = $state(false);
  let busy = $state(false);
  /** @type {unknown} */ let error = $state(null);
  const valid = $derived(q.trim().length > 0 && (!collection.trim() || /^[a-z0-9]+([.\-_][a-z0-9]+)*$/.test(collection.trim())));
  /** @param {string|null} cursor */
  async function load(cursor) {
    busy = true;
    const a = cursor ? asked : { q: q.trim(), collection: collection.trim() };
    const p = new URLSearchParams({ q: a.q, limit: String(PAGE) });
    if (a.collection) p.set('collection', a.collection);
    if (cursor) p.set('cursor', cursor);
    try {
      const r = /** @type {any} */ (await api.get(`/services/${sid}/atc-geo/places/search?${p}`));
      items = cursor ? [...items, ...r.items] : r.items; next = r.nextCursor; asked = a; searched = true; error = null;
    } catch (e) { error = e; if (!cursor) { items = []; next = null; searched = false; } } finally { busy = false; }
  }
</script>

<Panel title={t('ge.placeSearch')} bodyClass="stack">
  <form {@attach FormValidation.attach} class="row wrap" style="gap:8px" onsubmit={(e) => { e.preventDefault(); if (valid) load(null); }}>
    <input id="ge-place-q" class="input grow" style="min-width:150px" bind:value={q} placeholder="Kadıköy" aria-label={t('ge.placeName')} maxlength="100" required /><HelpTip text={t('help.ge.placeQ')} for="ge-place-q" />
    <input id="ge-place-collection" class="input mono" style="width:130px;flex:none" bind:value={collection} placeholder="stores" aria-label={t('ge.collection')} maxlength="80" /><HelpTip text={t('help.ge.placeCollection')} for="ge-place-collection" />
    <button type="submit" class="btn" disabled={!valid || busy}><Icon name="search" size={16} /><span class="hide-m"> {t('common.search')}</span></button>
  </form>
  {#if error}<ErrorBox error={error} onretry={() => load(null)} />
  {:else if !searched}<p class="small faint" style="margin:0">{t('ge.placeHint')}</p>
  {:else if !items.length}<p class="small faint" style="margin:0">{t('ge.placeNone')}</p>
  {:else}
    <ul class="hits">
      {#each items as p (`${p.collection}/${p.id}`)}
        <li>
          <div class="row" style="min-width:0;gap:6px"><strong class="truncate">{p.name}</strong><span class="grow"></span><span class="badge plain mono">{p.collection}</span></div>
          <div class="xs faint row" style="gap:6px"><span class="mono">{p.lat}, {p.lng}</span><CopyButton text={`${p.lat},${p.lng}`} /> · <span class="mono truncate">{p.id}</span></div>
        </li>
      {/each}
    </ul>
    <LoadMore cursor={next} {busy} onmore={() => load(next)} />
  {/if}
</Panel>

<style>
  .hits { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .hits li { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
</style>
