<script>
  import { Html } from '#lib/client/html.js';
  /** Search inside one index: query, facet filters, ranked results with highlights; index and document management. */
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import IndexForm from './IndexForm.svelte';
  import IndexTuning from './IndexTuning.svelte';
  import ListEditor from './ListEditor.svelte';
  import FilterBuilder from './FilterBuilder.svelte';
  import DocumentsImport from './DocumentsImport.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { goto } from '$app/navigation';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { Fmt } from '#lib/client/format.js';
  import { SearchTools } from '#lib/client/search-tools.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const PAGE = 20;
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-search/indexes/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  $effect(() => { res.load(); });
  const x = $derived(/** @type {any} */ (res.data)?.index);
  const facetKeys = $derived(/** @type {string[]} */ (x?.facets ?? []));

  // ---- search state (query and filters live in the URL)
  let q = $state(route.url.searchParams.get('q') ?? '');
  let sort = $state(route.url.searchParams.get('sort') ?? 'relevance');
  /** `search` ranks; `browse` walks the documents (newest first, or by id when there is a query) by keyset cursor, with the same query, filters and facets. */
  let mode = $state(route.url.searchParams.get('mode') === 'browse' ? 'browse' : 'search');
  /** Per-query typo correction: empty follows the index setting. */
  let typo = $state(route.url.searchParams.get('typo') ?? '');
  /** @type {Record<string, string[]>} */ let filters = $state(JSON.parse(route.url.searchParams.get('f') ?? '{}'));
  /** @type {any} */ let result = $state(null);
  /** @type {any[]} */ let hits = $state([]);
  let searching = $state(false);
  let more = $state(false);
  /** @type {unknown} */ let searchError = $state(null);
  let seq = 0;
  /** @param {string|null} [cursor] the previous page's nextCursor; none starts a new search */
  async function search(cursor = null) {
    if (!x) return;
    const mine = ++seq;
    if (!cursor) searching = true; else more = true;
    try {
      const r = /** @type {any} */ (mode === 'browse'
        ? await api.get(`${base}/documents?${SearchTools.browseQuery({ q, filters, facets: facetKeys, limit: PAGE, cursor })}`)
        : await api.post(`${base}/search`, { q: q.trim(), filters, facets: facetKeys, limit: PAGE, ...(cursor ? { cursor } : {}), highlight: true, sort, ...(typo ? { typo: typo === 'on' } : {}) }));
      if (mine !== seq) return;
      result = r; hits = cursor ? [...hits, ...r.items] : r.items; searchError = null;
    } catch (e) { if (mine === seq) { searchError = e; if (!cursor) { result = null; hits = []; } } } finally { if (mine === seq) { searching = false; more = false; } }
  }
  const timer = new FilterTimer(250);
  $effect(() => { q; sort; filters; typo; mode; x; timer.schedule(() => { Navigation.replaceQuery(route.url, { q, sort: sort === 'relevance' ? null : sort, f: Object.keys(filters).length ? JSON.stringify(filters) : null, typo: typo || null, mode: mode === 'browse' ? 'browse' : null }); search(); }); return () => timer.cancel(); });
  const activeFilters = $derived(Object.values(filters).reduce((a, v) => a + v.length, 0));
  /** Numeric range filters (and any value with no facet to tick it in), shown as removable chips. */
  const rangeChips = $derived(Object.entries(filters).flatMap(([k, vs]) => vs.filter((v) => SearchTools.isRange(v)).map((v) => ({ key: k, value: v }))));
  /** @param {string} key @param {string} value */
  function addFilter(key, value) { const cur = filters[key] ?? []; if (!cur.includes(value)) filters = { ...filters, [key]: [...cur, value] }; }
  /** @param {string} key @param {string} value */
  function toggle(key, value) {
    const cur = filters[key] ?? [];
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
    const copy = { ...filters };
    if (next.length) copy[key] = next; else delete copy[key];
    filters = copy;
  }
  /** Facet values to show: counts from the result, plus selected values that dropped out of the matched set (so they can be unticked). @param {string} key */
  const facetValues = (key) => { const counted = /** @type {{ value: string, count: number }[]} */ (result?.facets?.[key] ?? []); const extra = (filters[key] ?? []).filter((v) => !SearchTools.isRange(v) && !counted.some((c) => c.value === v)).map((v) => ({ value: v, count: 0 })); return [...counted, ...extra]; };

  // ---- document dialog
  /** @type {any} */ let doc = $state(null);
  let docBusy = $state(false);
  /** @param {string} docId */
  async function openDoc(docId) {
    try { doc = /** @type {any} */ (await api.get(`${base}/documents/${encodeURIComponent(docId)}`)).document; } catch (e) { toasts.error(e); }
  }
  /** @type {'delete'|'clear'|'deleteDoc'|'optimize'|'replaceList'|null} */ let confirm = $state(null);
  let busy = $state(false);
  /** @param {() => Promise<unknown>} fn @param {string|null} ok */
  async function run(fn, ok) {
    busy = true;
    try { await fn(); if (ok) toasts.ok(ok); confirm = null; await res.load(); return true; } catch (err) { toasts.error(err); return false; } finally { busy = false; }
  }
  let editOpen = $state(false);
  let addOpen = $state(false);
  /** @type {'synonyms'|'stopwords'|null} */ let listKind = $state(null);
  /** @type {any[]|null} */ let pending = $state(null);
  /** Whole-list replacement: the service stores exactly what is sent, so a non-empty list asks first. @param {any[]} list */
  function saveList(list) {
    const current = listKind === 'synonyms' ? x.synonyms : x.stopwords;
    if (current.length) { pending = list; confirm = 'replaceList'; return; }
    void putList(list);
  }
  /** @param {any[]} list */
  async function putList(list) {
    const kind = listKind;
    if (!kind) return;
    if (await run(() => api.put(`${base}/${kind}`, kind === 'synonyms' ? { groups: list } : { words: list }), t(kind === 'synonyms' ? 'se.synonymsSaved' : 'se.stopwordsSaved'))) { listKind = null; pending = null; }
  }
  /** @param {boolean} next */
  const setTypo = (next) => run(() => api.patch(base, { typoTolerance: next }), t('se.updated'));
  /** @type {any} */ let integrity = $state(null);
  async function checkIntegrity() {
    try { integrity = await api.get(`${base}/integrity`); toasts[integrity.status === 'ok' ? 'ok' : 'error'](integrity.status === 'ok' ? t('se.integrityOk') : t('se.integrityBad', { m: integrity.message ?? '' })); }
    catch (e) { toasts.error(e); }
  }
  const optimize = () => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/optimize`, {})); toasts.ok(t('se.optimized', { t: fmt.int(r.terms), g: fmt.int(r.trigrams), ms: fmt.int(r.durationMs) })); }, null);
  /** @param {Record<string, unknown>} patch */
  async function save(patch) {
    if (!Object.keys(patch).length) { toasts.info(t('se.noChanges')); editOpen = false; return; }
    await run(() => api.patch(base, patch), t('se.updated'));
    editOpen = false;
  }
  const clear = () => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/clear`, {})); toasts.ok(t('se.cleared', { n: r.removed })); hits = []; result = null; }, null);
  const deleteDoc = async () => { docBusy = true; try { await api.delete(`${base}/documents/${encodeURIComponent(doc.id)}`); toasts.ok(t('se.docDeleted')); confirm = null; doc = null; await Promise.all([res.load(), search()]); } catch (e) { toasts.error(e); } finally { docBusy = false; } };
  /** @param {unknown} v */
  const attrText = (v) => (Array.isArray(v) ? v.join(', ') : String(v));
</script>

<Page help={t('help.page.searchIndex')} docs={sid} title={x ? x.name : t('se.index')} back="/atc-search/{sid}">
  {#snippet actions()}
    {#if x && session.isAdmin}
      <button class="btn" onclick={() => { addOpen = true; }} disabled={busy} aria-label={t('se.addDocs')} title={t('se.addDocs')}><Icon name="plus" size={16} /><span class="hide-m"> {t('se.addDocs')}</span></button>
      <button class="btn" onclick={() => { editOpen = true; }} disabled={busy}><Icon name="settings" size={16} /><span class="hide-m"> {t('se.edit')}</span></button>
      <RowMenu label={t('common.actions')} items={[
        { label: t('se.checkIntegrity'), icon: 'shield', run: checkIntegrity },
        { label: t('se.optimize'), icon: 'refresh', run: () => { confirm = 'optimize'; } },
        { label: t('se.clear'), icon: 'x', danger: true, run: () => { confirm = 'clear'; } },
        { label: t('se.delete'), icon: 'trash', danger: true, run: () => { confirm = 'delete'; } },
      ]} />
    {/if}
    <button class="btn icon" onclick={() => { res.load(); search(); }} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !x}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        {#if x.description}<p style="margin-bottom:10px">{x.description}</p>{/if}
        {#if integrity}<p class="row wrap" style="gap:8px;margin:0 0 10px"><span class="small">{t('se.fts')}</span><StatusBadge status={integrity.status} />{#if integrity.message}<span class="small danger-text">{integrity.message}</span>{/if}<span class="xs faint">{t('se.integrityScope')}</span></p>{/if}
        <p class="xs faint" style="margin:0">{fmt.int(x.documents)} {t('se.documents').toLowerCase()} · {t('se.lastIndexed').toLowerCase()} {#if x.lastIndexedAt}<Time value={x.lastIndexedAt} />{:else}{t('se.never').toLowerCase()}{/if} · {t('se.weights').toLowerCase()} <span class="mono">{x.weights.title}/{x.weights.body}/{x.weights.tags}</span> · {fmt.int(x.searchesSinceStart)} {t('se.searches').toLowerCase()} · {t(`se.language.${x.language ?? 'none'}`)}</p>
      </div></div>

      <IndexTuning index={x} admin={session.isAdmin} busy={busy} ontypo={setTypo} onedit={(k) => { listKind = k; }} />

      <div class="row wrap" style="gap:10px">
        <div class="seg" role="group" aria-label={t('se.mode')}><button type="button" aria-pressed={mode === 'search'} onclick={() => { mode = 'search'; }}>{t('se.modeSearch')}</button><button type="button" aria-pressed={mode === 'browse'} onclick={() => { mode = 'browse'; }}>{t('se.modeBrowse')}</button></div><HelpTip text={t('help.se.mode')} />
      </div>

      <div class="row wrap" style="gap:10px;align-items:stretch">
        <input id="se-q" class="input grow" style="flex-basis:220px" type="search" placeholder={t('se.searchPlaceholder')} bind:value={q} aria-label={t('se.search')} /><HelpTip text={t('help.se.query')} for="se-q" />
        {#if mode === 'search'}
          <select id="se-sort" class="select" style="width:auto" bind:value={sort} aria-label={t('se.sort')}>{#each ['relevance', 'newest', 'oldest'] as s (s)}<option value={s}>{t(`se.sort.${s}`)}</option>{/each}</select><HelpTip text={t('help.se.sort')} for="se-sort" />
          <select id="se-typo" class="select" style="width:auto" bind:value={typo} aria-label={t('se.typo')}><option value="">{t('se.typo.default')}</option><option value="on">{t('se.typo.on')}</option><option value="off">{t('se.typo.off')}</option></select><HelpTip text={t('help.se.typo')} for="se-typo" />
        {/if}
      </div>
      <FilterBuilder onadd={addFilter} />
      {#if rangeChips.length}
        <div class="row wrap" style="gap:6px">
          {#each rangeChips as c (c.key + c.value)}<span class="badge plain"><span class="mono">{c.key}={c.value}</span> <button type="button" class="chip-x" aria-label={t('se.removeFilter')} title={t('se.removeFilter')} onclick={() => toggle(c.key, c.value)}><Icon name="x" size={12} /></button></span>{/each}
        </div>
      {/if}
      {#if mode === 'search' && result?.corrected}
        <Notice icon="search">{t('se.corrected', { to: result.corrected.to, from: result.corrected.from })}{#snippet actions()}<button class="btn sm" onclick={() => { typo = 'off'; }}>{t('se.searchExact')}</button>{/snippet}</Notice>
      {/if}

      <div class="layout {facetKeys.length ? 'two' : ''}">
        {#if facetKeys.length}
          <Panel title={t('se.filters')} bodyClass="stack">
            {#snippet aside()}{#if activeFilters}<button class="btn ghost sm" onclick={() => { filters = {}; }}>{t('se.clearFilters')}</button>{/if}{/snippet}
            {#each facetKeys as key (key)}
              <div class="field">
                <span class="subhead" style="margin:0">{key}<HelpTip text={t('help.se.facet')} for="facet-{key}" /></span>
                {#each facetValues(key) as v (v.value)}
                  <label class="checkbox small"><input type="checkbox" data-help-group="facet-{key}" checked={(filters[key] ?? []).includes(v.value)} onchange={() => toggle(key, v.value)} /> <span class="grow truncate" title={v.value}>{v.value}</span><span class="xs faint">{fmt.int(v.count)}</span></label>
                {:else}<span class="xs faint">–</span>{/each}
              </div>
            {/each}
          </Panel>
        {/if}
        <Panel title={result ? t(mode === 'browse' ? 'se.matchingCount' : 'se.resultCount', { n: fmt.int(result.total) }) : t('se.results')} flush>
          {#snippet aside()}{#if result?.query}<span class="xs faint mono truncate" style="max-width:260px" title={t('se.query')}>{result.query}</span>{/if}{/snippet}
          {#if searchError}<ErrorBox error={searchError} onretry={() => search()} />
          {:else if searching && !hits.length}<Skeleton rows={5} />
          {:else if !hits.length}
            {#if x.documents === 0}<Empty icon="search" title={t('se.emptyIndex')} desc={t('se.emptyIndexDesc')} />{:else}<Empty icon="search" title={t('se.noResults')} desc={t('se.noResultsDesc')} />{/if}
          {:else}
            <ul class="hits">
              {#each hits as h (h.id)}
                <li><button class="hit" onclick={() => openDoc(h.id)}>
                  <!-- eslint-disable svelte/no-at-html-tags -- Html.marks escapes the text; only the service's <mark> tags survive -->
                  <div class="row" style="min-width:0"><span class="hit-title truncate">{@html Html.marks(h.highlights?.title ?? h.title)}</span>{#if typeof h.score === 'number'}<span class="xs faint mono hide-m">{t('se.score')} {h.score.toFixed(4)}</span>{/if}</div>
                  {#if h.highlights?.body}<p class="small muted hit-body">{@html Html.marks(h.highlights.body)}</p>{/if}
                  <!-- eslint-enable svelte/no-at-html-tags -->
                  <div class="row wrap" style="gap:4px"><code class="xs">{h.id}</code>{#each h.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}{#each Object.entries(h.attrs) as [k, v] (k)}<span class="badge plain xs">{k}: {attrText(v)}</span>{/each}</div>
                </button></li>
              {/each}
            </ul>
            <LoadMore cursor={result?.nextCursor ?? null} busy={more} onmore={() => search(result.nextCursor)} />
          {/if}
        </Panel>
      </div>
    </div>
  {/if}
</Page>

<ListEditor open={listKind !== null} kind={listKind ?? 'synonyms'} initial={listKind === 'stopwords' ? (x?.stopwords ?? []) : (x?.synonyms ?? [])} {busy} onsubmit={saveList} onclose={() => { listKind = null; }} />
<DocumentsImport open={addOpen} {base} ondone={() => { addOpen = false; res.load(); search(); }} onclose={() => { addOpen = false; }} />
<IndexForm open={editOpen} initial={x} busy={busy} onsubmit={save} onclose={() => { editOpen = false; }} />
<Dialog help={t('help.dialog.seDocument')} open={doc !== null} title={doc?.title ?? t('se.document')} onclose={() => { doc = null; }} wide>
  {#if doc}
    <dl class="kv">
      <dt>{t('common.id')}</dt><dd class="row" style="min-width:0"><span class="mono">{doc.id}</span><CopyButton text={doc.id} /></dd>
      {#if doc.url}<dt>{t('se.url')}</dt><dd><a class="mono truncate" href={doc.url} target="_blank" rel="noreferrer">{doc.url}</a></dd>{/if}
      {#if doc.tags.length}<dt>{t('se.tags')}</dt><dd><span class="row wrap" style="gap:4px">{#each doc.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}</span></dd>{/if}
      {#if Object.keys(doc.attrs).length}<dt>{t('se.attrs')}</dt><dd><pre class="result">{JSON.stringify(doc.attrs, null, 2)}</pre></dd>{/if}
      {#if doc.body}<dt>{t('se.body')}</dt><dd><pre class="result">{doc.body}</pre></dd>{/if}
      <dt>{t('se.source')}</dt><dd><span class="mono small">{doc.source}</span> · <Time value={doc.updatedAt} mode="absolute" /></dd>
    </dl>
  {/if}
  {#snippet footer()}
    {#if session.isAdmin}<button class="btn danger" onclick={() => { confirm = 'deleteDoc'; }} disabled={docBusy}><Icon name="trash" size={14} /> {t('common.delete')}</button>{/if}
    <span class="grow"></span>
    <button class="btn" onclick={() => { doc = null; }}>{t('common.close')}</button>
  {/snippet}
</Dialog>
<Confirm open={confirm === 'replaceList'} title={t(listKind === 'stopwords' ? 'se.replaceStopwords' : 'se.replaceSynonyms')} message={t('se.replaceListDesc', { n: (listKind === 'stopwords' ? x?.stopwords : x?.synonyms)?.length ?? 0, m: pending?.length ?? 0 })} danger={pending?.length === 0} irreversible={false} confirmLabel={t('common.save')} {busy} onconfirm={() => putList(pending ?? [])} oncancel={() => { confirm = null; pending = null; }} />
<Confirm open={confirm === 'optimize'} title={t('se.optimize')} message={t('se.optimizeDesc')} confirmLabel={t('se.optimize')} {busy} onconfirm={optimize} oncancel={() => { confirm = null; }} />
<Confirm open={confirm === 'deleteDoc'} title={t('se.deleteDoc')} message={t('se.deleteDocDesc')} danger irreversible={false} confirmLabel={t('common.delete')} busy={docBusy} onconfirm={deleteDoc} oncancel={() => { confirm = null; }} />
<Confirm open={confirm === 'clear'} title={t('se.clear')} message={t('se.clearDesc')} danger typeWord={x?.name} confirmLabel={t('se.clear')} busy={busy} onconfirm={clear} oncancel={() => { confirm = null; }} />
<Confirm open={confirm === 'delete'} title={t('se.delete')} message={t('se.deleteDesc')} danger typeWord={x?.name} confirmLabel={t('common.delete')} busy={busy} onconfirm={() => run(async () => { await api.delete(base); goto(`/atc-search/${sid}`); }, t('se.deleted'))} oncancel={() => { confirm = null; }} />

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (min-width: 901px) { .layout.two { grid-template-columns: 240px minmax(0, 1fr); } }
  .hits { list-style: none; margin: 0; padding: 0; }
  .hits li + li { border-top: 1px solid var(--border); }
  .hit { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 12px 16px; color: inherit; font: inherit; cursor: pointer; }
  .hit:hover { background: var(--surface-2); }
  .hit-title { font-weight: 600; }
  .hit-body { margin: 4px 0 6px; }
  .chip-x { background: none; border: 0; padding: 0 0 0 2px; cursor: pointer; color: inherit; display: inline-flex; vertical-align: middle; }
</style>
