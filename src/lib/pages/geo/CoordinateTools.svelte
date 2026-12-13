<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** One coordinate, two questions: the nearest places (reverse geocoding) and the time zone it lies in. */
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const base = $derived(`/services/${sid}/atc-geo`);
  const fmt = $derived(new Fmt(i18n.lang));
  const COORD = /^-?\d{1,3}(\.\d+)?$/;
  let lat = $state('');
  let lon = $state('');
  let collection = $state('');
  let limit = $state('3');
  const valid = $derived(COORD.test(lat.trim()) && COORD.test(lon.trim()) && (!collection.trim() || /^[a-z0-9]+([.\-_][a-z0-9]+)*$/.test(collection.trim())));
  /** @type {'reverse'|'timezone'|null} */ let mode = $state(null);
  /** @type {any} */ let result = $state(null);
  /** @type {any} */ let error = $state(null);
  let busy = $state(false);
  /** @param {'reverse'|'timezone'} which */
  async function run(which) {
    if (!valid) return;
    busy = true; mode = which;
    const q = new URLSearchParams({ lat: lat.trim(), lon: lon.trim() });
    if (which === 'reverse') { if (collection.trim()) q.set('collection', collection.trim()); q.set('limit', limit); } else q.set('lang', i18n.lang);
    try { result = await api.get(`${base}/${which}?${q}`); error = null; } catch (e) { error = e; result = null; } finally { busy = false; }
  }
</script>

<Panel title={t('ge.coordinates')} bodyClass="stack">
  <form {@attach FormValidation.attach} class="stack" onsubmit={(e) => { e.preventDefault(); run('reverse'); }}>
    <div class="row wrap" style="gap:8px">
      <input id="ge-rev-lat" class="input grow mono" style="min-width:110px" bind:value={lat} placeholder="41.0082" aria-label={t('ge.lat')} required pattern={'-?\\d{1,3}(\\.\\d+)?'} /><HelpTip text={t('help.ge.lat')} for="ge-rev-lat" />
      <input id="ge-rev-lon" class="input grow mono" style="min-width:110px" bind:value={lon} placeholder="28.9784" aria-label={t('ge.lon')} required pattern={'-?\\d{1,3}(\\.\\d+)?'} /><HelpTip text={t('help.ge.lon')} for="ge-rev-lon" />
    </div>
    <div class="row wrap" style="gap:8px">
      <input id="ge-rev-collection" class="input grow mono" style="min-width:140px" bind:value={collection} placeholder="stores" aria-label={t('ge.collection')} maxlength="80" /><HelpTip text={t('help.ge.revCollection')} for="ge-rev-collection" />
      <select id="ge-rev-limit" class="select" style="width:84px;flex:none" bind:value={limit} aria-label={t('ge.limit')}>{#each ['1', '3', '5', '10'] as n (n)}<option value={n}>{n}</option>{/each}</select><HelpTip text={t('help.ge.revLimit')} for="ge-rev-limit" />
    </div>
    <div class="row wrap" style="gap:8px">
      <button type="submit" class="btn" disabled={!valid || busy}><Icon name="search" size={16} /> {t('ge.nearest')}</button>
      <button type="button" class="btn" disabled={!valid || busy} onclick={() => run('timezone')}><Icon name="clock" size={16} /> {t('ge.zoneOf')}</button>
    </div>
  </form>
  {#if error}
    {#if error.code === 'TIMEZONE_UNAVAILABLE'}<Empty icon="globe" title={t('ge.tzUnavailable')} desc={t('ge.tzUnavailableDesc')} />
    {:else}<ErrorBox error={error} onretry={() => mode && run(mode)} />{/if}
  {:else if result && mode === 'reverse'}
    {#if !result.items.length}<p class="small faint" style="margin:0">{t('ge.nearestNone', { km: fmt.int(result.searchedKm) })}</p>
    {:else}
      <ul class="hits">
        {#each result.items as p (`${p.collection}/${p.id}`)}
          <li>
            <div class="row" style="min-width:0;gap:6px"><strong class="truncate">{p.name}</strong><span class="badge plain mono">{p.collection}</span><span class="grow"></span><span class="num">{fmt.int(Math.round(p.distanceKm * 10) / 10)} km</span></div>
            <div class="xs faint row" style="gap:6px"><span class="mono">{p.lat}, {p.lng}</span><CopyButton text={`${p.lat},${p.lng}`} /> · {t('ge.bearing')} {p.bearing}° · <span class="mono">{p.id}</span></div>
          </li>
        {/each}
      </ul>
      <p class="xs faint" style="margin:0">{t('ge.searchedKm', { km: fmt.int(result.searchedKm) })}</p>
    {/if}
  {:else if result && mode === 'timezone'}
    <dl class="kv">
      <dt>{t('ge.timezone')}</dt><dd class="row" style="min-width:0"><span class="mono">{result.zone}</span><CopyButton text={result.zone} /><span class="badge plain">{t(`ge.tzSource.${result.source}`)}</span></dd>
      {#if result.timezone}
        <dt>{t('ge.tzOffset')}</dt><dd class="mono">{result.timezone.offset} · {result.timezone.abbreviation}{#if result.timezone.dst} <span class="badge plain">{t('ge.tzDst')}</span>{/if}</dd>
        <dt>{t('ge.tzLocal')}</dt><dd class="mono">{result.timezone.localTime.replace('T', ' ')}</dd>
        {#if result.timezone.longName}<dt>{t('ge.name')}</dt><dd>{result.timezone.longName}</dd>{/if}
      {/if}
    </dl>
  {:else}<p class="small faint" style="margin:0">{t('ge.coordinatesHint')}</p>{/if}
</Panel>

<style>
  .hits { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .hits li { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .num { font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap; }
</style>
