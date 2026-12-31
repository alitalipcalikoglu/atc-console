<script>
  import { KeyFields } from '#lib/client/key-fields.js';
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** One namespace: locales and chains, the key table with a missing filter, the key editor, import/export, publish and releases. */
  import { untrack } from 'svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import NamespaceForm from './NamespaceForm.svelte';
  import LocaleForm from './LocaleForm.svelte';
  import KeyEditor from './KeyEditor.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import ExportDialog from './ExportDialog.svelte';
  import ReleaseDiff from './ReleaseDiff.svelte';
  import { api, ApiError } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-content/namespaces/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  const ns = $derived(/** @type {any} */ (res.data)?.namespace);
  // Optional wiring of the service (machine translation) shows up in its capability list; asked once per page, not polled.
  const info = new Resource(() => api.get(`/services/${sid}/atc-content/info`));
  $effect(() => { info.load(); });
  const canMt = $derived(Array.isArray(/** @type {any} */ (info.data)?.capabilities) && /** @type {any} */ (info.data).capabilities.includes('machine-translation'));

  // ---- keys (search + missing filter in the URL, cursor paging)
  let q = $state(route.url.searchParams.get('q') ?? '');
  let missing = $state(route.url.searchParams.get('missing') ?? '');
  /** Review filter `state|locale`, e.g. `pending|tr`; empty = no filter. */
  let review = $state(route.url.searchParams.get('review') ?? '');
  const qs = () => { const p = new URLSearchParams({ limit: '50' }); if (q.trim()) p.set('q', q.trim()); if (missing) p.set('missing', missing); if (review) { const [st, l] = review.split('|'); p.set('review', st); if (l) p.set('reviewLocale', l); } return p.toString(); };
  const keys = new Paged(qs, (query, cursor) => api.get(`${base}/keys?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const timer = new FilterTimer();
  $effect(() => { q; missing; review; timer.schedule(() => { Navigation.replaceQuery(route.url, { q, missing, review }); keys.load(); }); return () => timer.cancel(); });
  /** Approve or reject one value as shown in the editor; the value is sent so a concurrent edit is not approved blindly. */
  /** @param {string} locale @param {'approve'|'reject'} decision @param {string} value */
  async function reviewValue(locale, decision, value) {
    if (!keyEntry) return;
    const key = keyEntry.key;
    await run(async () => {
      const r = /** @type {any} */ (await api.post(`${base}/review`, { decision, items: [{ key, locale, value }] }));
      if (r.skipped?.length) throw new Error(t(`ct.rvSkip.${r.skipped[0].code}`));
      keyEntry = /** @type {any} */ (await api.get(`${base}/keys/${encodeURIComponent(key)}`)).key;
      await Promise.all([keys.load(), res.load()]);
    }, t(decision === 'approve' ? 'ct.approved' : 'ct.rejected', { l: locale }));
  }

  // ---- releases (newest first, nextCursor paging)
  const releases = new Paged(() => `${base}/releases?limit=10`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  // Reload when the namespace changes; the loaders write state, so they run untracked.
  $effect(() => { base; untrack(() => { res.load(); releases.load(); }); });
  const reloadAll = () => Promise.all([res.load(), keys.load(), releases.load()]);

  // ---- actions
  /** @type {'delete'|'publish'|'rollback'|'restore'|'deleteLocale'|'makeDefault'|'deleteKey'|'mt'|null} */ let confirm = $state(null);
  /** @type {any} */ let target = $state(null);
  let busy = $state(false);
  /** @param {() => Promise<unknown>} fn @param {string|null} ok */
  async function run(fn, ok) {
    busy = true;
    try { await fn(); if (ok) toasts.ok(ok); confirm = null; target = null; return true; } catch (err) { failure.show(err); return false; } finally { busy = false; }
  }
  let editOpen = $state(false);
  /** @param {Record<string, unknown>} patch */
  async function saveNamespace(patch) {
    if (!Object.keys(patch).length) { toasts.info(t('ct.noChanges')); editOpen = false; return; }
    if (await run(async () => { await api.patch(base, patch); await reloadAll(); }, t('ct.updated'))) editOpen = false;
  }
  async function publish() {
    busy = true;
    try { const r = /** @type {any} */ (await api.post(`${base}/publish`, {})); toasts.ok(t('ct.publishedOk', { n: r.release.number })); confirm = null; await Promise.all([res.load(), releases.load()]); }
    catch (err) {
      // UNPUBLISHABLE lists the drifted values; show them in the key table.
      if (err instanceof ApiError && err.code === 'UNPUBLISHABLE') { confirm = null; toasts.error(t('ct.unpublishable', { n: /** @type {any} */ (err.details)?.problems?.length ?? '?' })); }
      else failure.show(err);
    } finally { busy = false; }
  }
  /** @param {boolean} restoreDraft */
  const rollback = (restoreDraft) => { const r = target.number; return run(async () => { const out = /** @type {any} */ (await api.post(`${base}/rollback`, { release: r, restoreDraft })); toasts.ok(t('ct.rolledBack', { n: out.release.number, r })); await reloadAll(); }, null); };

  let localeOpen = $state(false);
  /** @type {any} */ let localeTarget = $state(null);
  /** @param {string} locale @param {string|null} fallback */
  async function saveLocale(locale, fallback) {
    if (await run(async () => { await api.put(`${base}/locales/${encodeURIComponent(locale)}`, { fallback }); await reloadAll(); }, t('ct.localeSaved', { l: locale }))) { localeOpen = false; localeTarget = null; }
  }

  let keyOpen = $state(false);
  /** @type {any} */ let keyEntry = $state(null);
  /** @param {string} key @param {{ description?: string, values?: Record<string, string|null> }} body @param {KeyFields} madeFrom */
  async function saveKey(key, body, madeFrom) {
    if (keyEntry && !Object.keys(body).length) { toasts.info(t('ct.noChanges')); keyOpen = false; return; }
    busy = true;
    try {
      // Keys carry no version: the stored one is read first, so a save replaces neither another
      // person's newer text nor, when adding, a key that already exists.
      const stored = await storedKey(key);
      if (!keyEntry && stored) throw new Error(t('ct.keyExists', { key }));
      if (keyEntry && !stored) throw new Error(t('ct.keyGone', { key }));
      if (keyEntry && KeyFields.of(stored, ns).overtook(madeFrom, body)) {
        keyEntry = stored;
        throw new Error(t('ct.keyChanged'));
      }
      const r = /** @type {any} */ (await api.put(`${base}/keys/${encodeURIComponent(key)}`, body));
      if (r.mismatched.length) toasts.info(t('ct.keyMismatch', { l: r.mismatched.join(', ') })); else toasts.ok(t('ct.keySaved', { key }));
      keyOpen = false; keyEntry = null;
      await Promise.all([res.load(), keys.load()]);
    } catch (err) { failure.show(err); } finally { busy = false; }
  }
  /** The key as stored now, or `null` when there is none. @param {string} key @returns {Promise<any>} */
  async function storedKey(key) {
    try { return /** @type {any} */ (await api.get(`${base}/keys/${encodeURIComponent(key)}`)).key; } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }
  const deleteKey = () => run(async () => { await api.delete(`${base}/keys/${encodeURIComponent(target.key)}`); keyOpen = false; keyEntry = null; await Promise.all([res.load(), keys.load()]); }, t('ct.keyDeleted'));

  let importOpen = $state(false);
  /** @type {any} */ let report = $state(null);
  /** @param {string} locale @param {object} strings @param {'merge'|'replace'} mode @param {boolean} dryRun a dry run reports what would change and stores nothing */
  async function runImport(locale, strings, mode, dryRun) {
    busy = true;
    try {
      report = await api.post(`${base}/import${dryRun ? '?dryRun=true' : ''}`, { locale, strings, mode });
      if (dryRun) toasts.info(t('ct.dryRunDone', { a: report.added, u: report.updated, r: report.removed }));
      else { toasts.ok(t('ct.importDone', { a: report.added, u: report.updated, s: report.unchanged, i: report.invalidCount })); await Promise.all([res.load(), keys.load()]); }
    }
    catch (err) { failure.show(err); } finally { busy = false; }
  }
  let diffOpen = $state(false);

  /** Reload the open key and the lists after a change made from the editor. */
  async function refreshKey() {
    if (!keyEntry) return;
    keyEntry = /** @type {any} */ (await api.get(`${base}/keys/${encodeURIComponent(keyEntry.key)}`)).key;
    await Promise.all([keys.load(), res.load()]);
  }
  /** @param {string} locale @param {string|null} assignee */
  const assign = (locale, assignee) => run(async () => { await api.patch(`${base}/reviews/${encodeURIComponent(`${keyEntry.key}:${locale}`)}`, { assignee }); await refreshKey(); }, t(assignee ? 'ct.assigned' : 'ct.unassigned', { l: locale, a: assignee ?? '' }));
  /** @type {string|null} */ let mtLocale = $state(null);
  /** Machine translation stores a pending value (origin mt); an existing value needs overwrite. */
  const translate = () => run(async () => {
    const locale = /** @type {string} */ (mtLocale);
    const r = /** @type {any} */ (await api.post(`${base}/keys/${encodeURIComponent(keyEntry.key)}/mt`, { target: locale, ...(keyEntry.values[locale] ? { overwrite: true } : {}) }));
    toasts.ok(t(`ct.mtDone.${r.result}`, { l: locale }));
    mtLocale = null;
    await refreshKey();
  }, null);
  let exportOpen = $state(false);

  /** @param {any} k */
  const keyStatus = (k) => {
    const have = Object.keys(k.values).length;
    const all = ns?.locales.length ?? 0;
    if (k.mismatched.length) return { status: 'mismatch', label: t('ct.mismatch') };
    if (have >= all) return { status: 'complete', label: t('ct.complete') };
    return { status: 'missing', label: t('ct.translated', { n: have, m: all }) };
  };
  const nextRelease = $derived((releases.items[0]?.number ?? 0) + 1);
</script>

<Page help={t('help.page.contentNamespace')} docs={sid} title={ns ? ns.name : t('ct.namespace')} back="/atc-content/{sid}">
  {#snippet actions()}
    {#if ns && session.isAdmin}
      <button class="btn primary" onclick={() => { confirm = 'publish'; }} disabled={busy}><Icon name="upload" size={16} /><span class="hide-m"> {t('ct.publish')}</span></button>
      <button class="btn" onclick={() => { report = null; importOpen = true; }} disabled={busy}><Icon name="file" size={16} /><span class="hide-m"> {t('ct.import')}</span></button>
    {/if}
    {#if ns}<button class="btn" onclick={() => { exportOpen = true; }}><Icon name="download" size={16} /><span class="hide-m"> {t('ct.export')}</span></button>{/if}
    {#if ns && session.isAdmin}
      <RowMenu label={t('common.actions')} items={[
        { label: t('ct.edit'), icon: 'settings', run: () => { editOpen = true; } },
        { label: t('ct.delete'), icon: 'trash', danger: true, run: () => { confirm = 'delete'; } },
      ]} />
    {/if}
    <RefreshButton onclick={reloadAll} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !ns}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row wrap toolbar close">
          {#if !ns.release}<StatusBadge status="draft" label={t('ct.notPublished')} />
          {:else if ns.unpublishedChanges}<StatusBadge status="draft" label={t('ct.unpublished')} />
          {:else}<StatusBadge status="published" label={t('ct.upToDate')} />{/if}
          {#if ns.release}<span class="small">{t('ct.release')} <span class="mono">#{ns.release.number}</span> · <Time value={ns.release.createdAt} /></span>{/if}
          {#if ns.mismatched}<StatusBadge status="mismatch" label="{fmt.int(ns.mismatched)} {t('ct.mismatched').toLowerCase()}" />{/if}
        </div>
        {#if ns.description}<p class="lead close">{ns.description}</p>{/if}
        <p class="xs faint">{fmt.int(ns.keys)} {t('ct.keys').toLowerCase()} · {t('ct.defaultLocale').toLowerCase()} <span class="mono">{ns.defaultLocale}</span> · {t('common.updated').toLowerCase()} <Time value={ns.draftUpdatedAt} /></p>
      </div></div>

      <div class="layout two">
        <Panel title={t('ct.locales')} flush>
          {#snippet aside()}{#if session.isAdmin}<button class="btn sm" onclick={() => { localeTarget = null; localeOpen = true; }} disabled={busy}><Icon name="plus" size={14} /> {t('ct.addLocale')}</button>{/if}{/snippet}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('ct.locale')}</th><th>{t('ct.chain')}</th><th>{t('ct.missing')}</th><th>{t('ct.rvPending')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
            <tbody>
              {#each ns.locales as l (l.locale)}
                <tr>
                  <td><span class="row tight"><code>{l.locale}</code>{#if l.locale === ns.defaultLocale}<StatusBadge status="default" label={t('ct.default')} />{/if}</span></td>
                  <td class="mono small">{l.chain.join(' → ')}</td>
                  <td>{#if ns.missing[l.locale]}<button class="linkish" onclick={() => { missing = l.locale; }}>{fmt.int(ns.missing[l.locale])}</button>{:else}0{/if}</td>
                  <td>{#if ns.review?.[l.locale]?.pending}<button class="linkish" onclick={() => { review = `pending|${l.locale}`; }}>{fmt.int(ns.review[l.locale].pending)}</button>{:else}0{/if}{#if ns.review?.[l.locale]?.rejected}<button class="linkish danger-text xs remove" onclick={() => { review = `rejected|${l.locale}`; }}>{t('ct.rvRejectedN', { n: ns.review[l.locale].rejected })}</button>{/if}</td>
                  {#if session.isAdmin}<td class="align-end">{#if l.locale !== ns.defaultLocale}<RowMenu label={t('common.actions')} items={[
                    { label: t('ct.fallback'), icon: 'settings', run: () => { localeTarget = l; localeOpen = true; } },
                    { label: t('ct.makeDefault'), icon: 'flag', run: () => { target = l; confirm = 'makeDefault'; } },
                    { label: t('ct.deleteLocale'), icon: 'trash', danger: true, run: () => { target = l; confirm = 'deleteLocale'; } },
                  ]} />{/if}</td>{/if}
                </tr>
              {/each}
            </tbody>
          </table></div>
        </Panel>

        <Panel title={t('ct.releases')} flush>
          {#snippet aside()}{#if releases.items.length > 1}<button class="btn sm" onclick={() => { diffOpen = true; }}><Icon name="activity" size={14} /> {t('ct.diff')}</button>{/if}{/snippet}
          {#if releases.error}<ErrorBox error={releases.error} onretry={() => releases.load()} />
          {:else if !releases.items.length}<Empty icon="history" title={t('ct.noReleases')} desc={t('ct.noReleasesDesc')} />
          {:else}
            <div class="table-wrap"><table class="table">
              <thead><tr><th>{t('ct.release')}</th><th class="hide-m">{t('ct.keys')}</th><th>{t('common.created')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
              <tbody>
                {#each releases.items as r, i (r.number)}
                  <tr>
                    <td><span class="row wrap tight"><span class="mono">#{r.number}</span>{#if i === 0}<StatusBadge status="published" label={t('ct.published')} />{/if}{#if r.rollbackOf}<span class="badge plain xs">{t('ct.rollbackOf', { r: r.rollbackOf })}</span>{/if}</span>{#if r.note}<div class="xs faint truncate cap-m">{r.note}</div>{/if}</td>
                    <td class="hide-m">{fmt.int(r.keys)}</td>
                    <td class="small"><Time value={r.createdAt} /><div class="xs faint mono">{r.createdBy}</div></td>
                    {#if session.isAdmin}<td class="align-end">{#if i > 0}<RowMenu label={t('common.actions')} items={[
                      { label: t('ct.rollback'), icon: 'history', run: () => { target = r; confirm = 'rollback'; } },
                      { label: t('ct.rollbackRestore'), icon: 'history', danger: true, run: () => { target = r; confirm = 'restore'; } },
                    ]} />{/if}</td>{/if}
                  </tr>
                {/each}
              </tbody>
            </table></div>
            <LoadMore list={releases} />
          {/if}
        </Panel>
      </div>

      <Panel title={t('ct.keys')} flush>
        {#snippet aside()}
          <select id="ct-missing" class="select fit" bind:value={missing} aria-label={t('ct.missing')}><option value="">{t('ct.allKeys')}</option>{#each ns.locales as l (l.locale)}<option value={l.locale}>{t('ct.missingIn', { l: l.locale })}</option>{/each}</select><HelpTip text={t('help.ct.missingFilter')} for="ct-missing" />
          <select id="ct-review" class="select fit" bind:value={review} aria-label={t('ct.review')}><option value="">{t('ct.rvAny')}</option>{#each ns.locales as l (l.locale)}<option value="pending|{l.locale}">{t('ct.rvPendingIn', { l: l.locale })}</option><option value="rejected|{l.locale}">{t('ct.rvRejectedIn', { l: l.locale })}</option>{/each}</select><HelpTip text={t('help.ct.reviewFilter')} for="ct-review" />
          <input id="ct-search" class="input key-search" type="search" placeholder={t('ct.search')} bind:value={q} /><HelpTip text={t('help.ct.search')} for="ct-search" />
          {#if session.isAdmin}<button class="btn sm" onclick={() => { keyEntry = null; keyOpen = true; }} disabled={busy}><Icon name="plus" size={14} /> {t('ct.addKey')}</button>{/if}
        {/snippet}
        {#if keys.error}<ErrorBox error={keys.error} onretry={() => keys.load()} />
        {:else if keys.loading && !keys.items.length}<Skeleton rows={6} />
        {:else if !keys.items.length}<Empty icon="languages" title={t('ct.emptyKeys')} desc={t('ct.emptyKeysDesc')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('ct.key')}</th><th class="hide-m">{ns.defaultLocale}</th><th>{t('common.status')}</th><th class="hide-m">{t('common.updated')}</th></tr></thead>
            <tbody>
              {#each keys.items as k (k.key)}
                {const s = $derived(keyStatus(k))}
                <LinkRow onopen={() => { keyEntry = k; keyOpen = true; }}>
                  {#snippet primary()}<code>{k.key}</code>{#if k.description}<div class="xs faint truncate cap-l">{k.description}</div>{/if}{/snippet}
                  <td class="hide-m small truncate cap-3xl">{k.values[ns.defaultLocale] ?? '–'}</td>
                  <td><StatusBadge status={s.status} label={s.label} /></td>
                  <td class="hide-m small"><Time value={k.updatedAt} /></td>
                </LinkRow>
              {/each}
            </tbody>
          </table></div>
          <LoadMore list={keys} />
        {/if}
      </Panel>
    </div>
  {/if}
</Page>

<NamespaceForm {failure} open={editOpen} initial={ns} {busy} onsubmit={saveNamespace} onclose={() => { editOpen = false; }} />
<LocaleForm {failure} open={localeOpen} {ns} locale={localeTarget} {busy} onsubmit={saveLocale} onclose={() => { localeOpen = false; localeTarget = null; }} />
<KeyEditor {failure} open={keyOpen} {sid} {base} {ns} entry={keyEntry} {busy} admin={session.isAdmin} {canMt} onsubmit={saveKey} onassign={session.isAdmin ? assign : undefined} onmt={session.isAdmin ? (l) => { mtLocale = l; confirm = 'mt'; } : undefined} onreview={session.isAdmin ? reviewValue : undefined} ondelete={session.isAdmin ? () => { target = keyEntry; confirm = 'deleteKey'; } : undefined} onclose={() => { keyOpen = false; keyEntry = null; }} />
<ImportDialog {failure} open={importOpen} {ns} {busy} {report} onsubmit={runImport} onclose={() => { importOpen = false; report = null; }} />
<ReleaseDiff open={diffOpen} {base} releases={releases.items} onclose={() => { diffOpen = false; }} />
<ExportDialog open={exportOpen} {sid} {ns} onclose={() => { exportOpen = false; }} />
<Confirm {failure} open={confirm === 'publish'} title={t('ct.publish')} message={t('ct.publishDesc', { n: nextRelease })} confirmLabel={t('ct.publish')} {busy} onconfirm={publish} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'rollback'} title={t('ct.rollback')} message={t('ct.rollbackDesc', { r: target?.number ?? '' })} confirmLabel={t('ct.rollback')} {busy} onconfirm={() => rollback(false)} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'restore'} title={t('ct.rollbackRestore')} message={t('ct.rollbackRestoreDesc', { r: target?.number ?? '' })} danger confirmLabel={t('ct.rollbackRestore')} {busy} onconfirm={() => rollback(true)} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'makeDefault'} title={t('ct.makeDefault')} message={t('ct.makeDefaultDesc', { l: target?.locale ?? '' })} confirmLabel={t('ct.makeDefault')} {busy} onconfirm={() => run(async () => { await api.patch(base, { defaultLocale: target.locale }); await reloadAll(); }, t('ct.updated'))} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'deleteLocale'} title={t('ct.deleteLocale')} message={t('ct.deleteLocaleDesc', { l: target?.locale ?? '' })} danger typeWord={target?.locale} confirmLabel={t('common.delete')} {busy} onconfirm={() => run(async () => { await api.delete(`${base}/locales/${encodeURIComponent(target.locale)}`); if (missing === target.locale) missing = ''; await reloadAll(); }, t('ct.localeDeleted', { l: target?.locale ?? '' }))} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'mt'} title={t('ct.mt')} message={t(keyEntry?.values?.[mtLocale ?? ''] ? 'ct.mtOverwriteDesc' : 'ct.mtDesc', { l: mtLocale ?? '' })} confirmLabel={t('ct.mt')} {busy} onconfirm={translate} oncancel={() => { confirm = null; mtLocale = null; }} />
<Confirm {failure} open={confirm === 'deleteKey'} title={t('ct.deleteKey')} message={t('ct.deleteKeyDesc', { key: target?.key ?? '' })} danger typeWord={target?.key} confirmLabel={t('common.delete')} {busy} onconfirm={deleteKey} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('ct.delete')} message={t('ct.deleteDesc')} danger typeWord={ns?.name} confirmLabel={t('common.delete')} {busy} onconfirm={() => run(async () => { await api.delete(base); Navigation.follow(`/atc-content/${sid}`); }, t('ct.deleted'))} oncancel={() => { confirm = null; }} />

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (min-width: 1101px) { .layout.two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
  .linkish { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font: inherit; }
  .linkish:hover { text-decoration: underline; }
  .key-search { width: 220px; }
  @media (max-width: 600px) { .key-search { width: 100%; } }
  .remove { margin-left: 6px; }
</style>
