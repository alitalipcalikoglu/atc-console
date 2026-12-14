<script>
  /** Shared audiences: list with the flags that reference each, create/edit dialog with valueless rules, delete behind a typed confirmation. */
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import RuleEditor from './RuleEditor.svelte';
  import { FormValidation } from '#lib/client/validation.js';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
  import { Navigation } from '#lib/client/navigation.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const session = useSession();
  const base = $derived(`/services/${sid}/atc-flags/segments`);
  let q = $state(route.url.searchParams.get('q') ?? '');
  /** @type {any[]} */ let items = $state([]);
  /** @type {string|null} */ let cursor = $state(null);
  let more = $state(false);
  const qs = (/** @type {string|null} */ c) => { const p = new URLSearchParams({ limit: '50' }); if (q.trim()) p.set('q', q.trim()); if (c) p.set('cursor', c); return p.toString(); };
  const list = new Resource(async () => { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}?${qs(null)}`)); items = r.items; cursor = r.nextCursor; return r; });
  const timer = new FilterTimer();
  $effect(() => { q; timer.schedule(() => { Navigation.replaceQuery(route.url, { q }); list.load(); }); return () => timer.cancel(); });
  async function loadMore() {
    more = true;
    try { const r = /** @type {{ items: any[], nextCursor: string|null }} */ (await api.get(`${base}?${qs(cursor)}`)); items = [...items, ...r.items]; cursor = r.nextCursor; } catch (e) { toasts.error(e); } finally { more = false; }
  }

  // Create / edit dialog. The key is fixed once created; rules of a referenced segment may come back as a change request (202).
  /** @type {any|null} */ let editing = $state(null);
  let dialogOpen = $state(false);
  /** @type {HTMLFormElement|undefined} */ let formEl = $state();
  let fKey = $state('');
  let fDescription = $state('');
  /** @type {any[]} */ let fRules = $state([]);
  let saving = $state(false);
  /** @param {any|null} s */
  function openDialog(s) { editing = s; fKey = s?.key ?? ''; fDescription = s?.description ?? ''; fRules = structuredClone($state.snapshot(s?.rules ?? [])); dialogOpen = true; }
  const duplicateIds = $derived(fRules.some((r, i) => fRules.findIndex((x) => x.id === r.id) !== i));
  const emptyRule = $derived(fRules.some((r) => !r.match || !Object.keys(r.match).length));
  async function submit() {
    saving = true;
    try {
      if (editing) {
        /** @type {Record<string, unknown>} */ const patch = {};
        if (fDescription.trim() !== editing.description) patch.description = fDescription.trim();
        if (JSON.stringify(fRules) !== JSON.stringify(editing.rules)) patch.rules = fRules;
        if (!Object.keys(patch).length) { dialogOpen = false; return; }
        const r = /** @type {any} */ (await api.patch(`${base}/${encodeURIComponent(editing.key)}`, patch));
        toasts.ok(r?.change ? t('fl.chRequested', { env: r.change.env }) : t('fl.segmentUpdated'));
      } else {
        const r = /** @type {any} */ (await api.post(base, { key: fKey.trim(), description: fDescription.trim(), rules: fRules }));
        toasts.ok(t('fl.segmentCreated', { key: r.segment.key }));
      }
      dialogOpen = false;
      await list.load();
    } catch (e) { toasts.error(e); } finally { saving = false; }
  }
  /** @type {any|null} */ let deleting = $state(null);
  let deleteBusy = $state(false);
  async function remove() {
    if (!deleting) return;
    deleteBusy = true;
    try { await api.delete(`${base}/${encodeURIComponent(deleting.key)}`); toasts.ok(t('fl.segmentDeleted')); deleting = null; await list.load(); } catch (e) { toasts.error(e); } finally { deleteBusy = false; }
  }
</script>

<Page help={t('help.page.flagsSegments')} docs={sid} title={t('fl.segments')} desc={t('fl.segmentsDesc')} back="/atc-flags/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => openDialog(null)} aria-label={t('fl.createSegment')} title={t('fl.createSegment')}><Icon name="plus" size={16} /><span class="hide-m"> {t('fl.createSegment')}</span></button>{/if}
    <button class="btn icon" onclick={() => list.load()} disabled={list.loading} aria-label={t('common.refresh')}><Icon name="refresh" size={16} /></button>
  {/snippet}
  <Panel title={t('fl.segments')} flush>
    {#snippet aside()}
      <input id="sg-search" class="input" style="width:min(220px,100%)" type="search" placeholder={t('common.search')} bind:value={q} /><HelpTip text={t('help.fl.segmentSearch')} for="sg-search" />
    {/snippet}
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if list.loading && !items.length}<Skeleton rows={5} />
    {:else if !items.length}<Empty icon="users" title={t('fl.segmentsEmpty')} desc={t('fl.segmentsEmptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('fl.key')}</th><th class="hide-m">{t('fl.rules')}</th><th>{t('fl.usedBy')}</th><th class="hide-m">{t('common.updated')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
        <tbody>
          {#each items as s (s.key)}
            <tr>
              <td><code>{s.key}</code>{#if s.description}<div class="xs faint truncate" style="max-width:280px">{s.description}</div>{/if}</td>
              <td class="hide-m small">{t('fl.rulesCount', { n: s.rules.length })}</td>
              <td>{#if s.usedBy.length}<span class="row wrap" style="gap:4px">{#each s.usedBy as k (k)}<a class="badge plain" href="/atc-flags/{sid}/flags/{encodeURIComponent(k)}">{k}</a>{/each}</span>{:else}<span class="xs faint">{t('fl.notUsed')}</span>{/if}</td>
              <td class="hide-m small"><Time value={s.updatedAt} /></td>
              {#if session.isAdmin}<td style="text-align:right"><RowMenu items={[
                { label: t('fl.editSegment'), icon: 'settings', run: () => openDialog(s) },
                { label: t('fl.deleteSegment'), icon: 'trash', danger: true, run: () => { deleting = s; } },
              ]} /></td>{/if}
            </tr>
          {/each}
        </tbody>
      </table></div>
      <LoadMore {cursor} busy={more} onmore={loadMore} />
    {/if}
  </Panel>
</Page>

<Dialog help={t('help.dialog.segment')} open={dialogOpen} title={editing ? t('fl.editSegment') : t('fl.createSegment')} onclose={() => { dialogOpen = false; }} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
      <div class="field"><FieldLabel for="sg-key" help={t('help.fl.segmentKey')}>{t('fl.key')}</FieldLabel><input id="sg-key" class="input mono" bind:value={fKey} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="beta-testers" disabled={Boolean(editing)} /></div>
      <div class="field"><FieldLabel for="sg-desc" help={t('help.fl.segmentDescription')}>{t('fl.description')}</FieldLabel><input id="sg-desc" class="input" bind:value={fDescription} maxlength="500" /></div>
    </div>
    <div class="field"><span class="small" style="font-weight:550;color:var(--text-2)">{t('fl.segmentRules')}<HelpTip text={t('help.fl.segmentRules')} /></span>
      <RuleEditor valueless idPrefix="sg" rules={fRules} onchange={(rules) => { fRules = rules; }} /></div>
    {#if editing?.usedBy?.length}<p class="hint" style="margin:0">{t('fl.usedBy')}: {editing.usedBy.join(', ')}</p>{/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={() => { dialogOpen = false; }} disabled={saving}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={saving || duplicateIds || emptyRule || (!editing && !fKey.trim())}>{editing ? t('common.save') : t('fl.createSegment')}</button>
  {/snippet}
</Dialog>

<Confirm open={deleting !== null} title={t('fl.deleteSegment')} message={t('fl.deleteSegmentDesc')} danger typeWord={deleting?.key} confirmLabel={t('common.delete')} busy={deleteBusy} onconfirm={remove} oncancel={() => { deleting = null; }} />
