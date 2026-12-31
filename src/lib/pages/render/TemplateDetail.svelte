<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** One render template: versions, the layout editor with sample data, preview, publish, delete. */
  import { untrack } from 'svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import TemplateForm from './TemplateForm.svelte';
  import RenderForm from './RenderForm.svelte';
  import PageNumbersForm from './PageNumbersForm.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import { api, ApiError } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  import { SAMPLES, STARTER_DATA } from './starter.js';
  const session = useSession();
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const base = $derived(`/services/${sid}/atc-render/templates/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  $effect(() => { res.load(); });
  const x = $derived(/** @type {any} */ (res.data)?.template);
  const versions = $derived(/** @type {any[]} */ (/** @type {any} */ (res.data)?.versions ?? []));

  // ---- editor
  let layoutText = $state('');
  // Sample data that last previewed fine is kept in memory per template (not browser storage: it may hold real data).
  let dataText = $state(untrack(() => SAMPLES.get(`${sid}/${id}`)) ?? JSON.stringify(STARTER_DATA, null, 2));
  let note = $state('');
  /** Whether the version being edited carries sample data, and whether publishing stores the data editor's content as the new version's. */
  let hasSample = $state(false);
  let keepSample = $state(true);
  /** @type {number|null} */ let editingFrom = $state(null);
  /** The editors as they were last filled or published: anything else is an unsaved edit. */
  let kept = $state.raw({ layout: '', data: untrack(() => dataText) });
  const edited = $derived(layoutText !== kept.layout || dataText !== kept.data);
  /** A version waiting to replace edited editors. @type {number|null} */ let replacing = $state(null);
  /** @type {{ path: string, message: string }[]} */ let problems = $state([]);
  let busy = $state(false);
  /** Whether the version is in the editors now. @param {number} v */
  async function loadVersion(v) {
    try {
      const r = /** @type {any} */ (await api.get(`${base}/versions/${v}`));
      layoutText = JSON.stringify(r.version.layout, null, 2);
      // A version's own sample data fills the data editor; one without keeps what is there.
      if (r.version.sampleData) { dataText = JSON.stringify(r.version.sampleData, null, 2); hasSample = true; } else hasSample = false;
      kept = { layout: layoutText, data: r.version.sampleData ? dataText : kept.data };
      editingFrom = v;
      problems = [];
      return true;
    } catch (e) { failure.show(e); return false; }
  }
  /** @param {number} v */
  async function open(v) {
    if (!(await loadVersion(v))) return;
    replacing = null;
    toasts.info(t('rd.loaded', { v }));
  }
  // Fill the editor once with the latest version; reloads of the page data never overwrite edits.
  $effect(() => { const latest = x?.latestVersion; if (latest) untrack(() => { if (editingFrom === null) loadVersion(latest); }); });
  /** @param {string} text */
  const parse = (text) => { try { return { value: JSON.parse(text), error: null }; } catch (e) { return { value: null, error: e instanceof Error ? e.message : String(e) }; } };
  const layout = $derived(parse(layoutText));
  const data = $derived(parse(dataText || '{}'));
  const valid = $derived(!layout.error && !data.error && layout.value && typeof layout.value === 'object');
  /** @param {unknown} err */
  function show(err) {
    if (err instanceof ApiError && (err.code === 'VALIDATION_FAILED' || err.status === 422)) {
      const d = /** @type {any} */ (err.details);
      problems = Array.isArray(d) ? d.map((p) => ({ path: p.path ?? '', message: p.message ?? '' })) : [{ path: d?.block ?? '', message: err.message }];
      return;
    }
    failure.show(err);
  }
  async function preview() {
    busy = true;
    try { await api.download(`/services/${sid}/atc-render/preview`, { layout: layout.value, data: data.value ?? {} }, `${id}-preview.pdf`); problems = []; SAMPLES.set(`${sid}/${id}`, dataText); }
    catch (e) { show(e); } finally { busy = false; }
  }
  /** The stored version as the service renders it: with its own sample data, nothing taken from the editor. */
  async function previewStored() {
    const v = editingFrom ?? x?.latestVersion;
    busy = true;
    try { await api.download(`${base}/preview`, { version: v }, `${id}-v${v}-preview.pdf`); } catch (e) { show(e); } finally { busy = false; }
  }
  let pageNumbersOpen = $state(false);
  /** @param {Record<string, unknown>|null} pageNumbers */
  function applyPageNumbers(pageNumbers) {
    const next = { ...layout.value };
    if (pageNumbers) next.pageNumbers = pageNumbers; else delete next.pageNumbers;
    layoutText = JSON.stringify(next, null, 2);
    pageNumbersOpen = false;
  }
  /** @type {'publish'|'delete'|null} */ let confirm = $state(null);
  async function publish() {
    busy = true;
    try {
      const sample = keepSample && data.value && Object.keys(data.value).length ? { sampleData: data.value } : {};
      const r = /** @type {any} */ (await api.post(`${base}/versions`, { layout: layout.value, ...(note.trim() ? { note: note.trim() } : {}), ...sample }));
      toasts.ok(t('rd.published', { n: r.version.version }));
      kept = { layout: layoutText, data: sample.sampleData ? dataText : kept.data }; editingFrom = r.version.version; note = ''; problems = []; confirm = null;
      await res.load();
    } catch (e) { problems = []; show(e); if (problems.length) confirm = null; } finally { busy = false; }
  }
  async function remove() {
    busy = true;
    try { await api.delete(base); toasts.ok(t('rd.deleted')); Navigation.follow(`/atc-render/${sid}`); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  let queueOpen = $state(false);
  /** @param {{ template: string, version: number, data: object, filename?: string, store: boolean }} body */
  async function queue(body) {
    busy = true;
    try { const r = /** @type {any} */ (await api.post(`/services/${sid}/atc-render/renders`, body)); toasts.ok(t('rd.queued', { id: r.job.id })); queueOpen = false; SAMPLES.set(`${sid}/${id}`, dataText); Navigation.follow(`/atc-render/${sid}/renders/${r.job.id}`); }
    catch (e) { show(e); } finally { busy = false; }
  }
  let editOpen = $state(false);
  /** @param {{ description: string }} body */
  async function describe(body) {
    busy = true;
    try { await api.patch(base, body); toasts.ok(t('rd.updated')); editOpen = false; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.renderTemplate')} docs={sid} title={x ? x.name : t('rd.template')} back="/atc-render/{sid}">
  {#snippet actions()}
    {#if x}<button class="btn primary" onclick={preview} disabled={busy || !valid || !session.isAdmin}><Icon name="download" size={16} /><span class="hide-m"> {t('rd.preview')}</span></button>{/if}
    {#if x && session.isAdmin}
      <button class="btn" onclick={() => { confirm = 'publish'; }} disabled={busy || !valid}><Icon name="upload" size={16} /><span class="hide-m"> {t('rd.publish')}</span></button>
      <RowMenu label={t('common.actions')} items={[
        { label: t('rd.previewStored'), icon: 'download', run: previewStored },
        { label: t('rd.pageNumbers'), icon: 'settings', run: () => { pageNumbersOpen = true; } },
        { label: t('rd.queue'), icon: 'clock', run: () => { queueOpen = true; } },
        { label: t('rd.edit'), icon: 'settings', run: () => { editOpen = true; } },
        { label: t('rd.delete'), icon: 'trash', danger: true, run: () => { confirm = 'delete'; } },
      ]} />
    {/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !x}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      {#if x.description}<div class="card"><div class="card-body"><p class="no-margin">{x.description}</p></div></div>{/if}
      <div class="layout two">
        <Panel title={t('rd.editor')} bodyClass="stack">
          {#snippet aside()}{#if editingFrom !== null}<span class="xs faint">{t('rd.editingFrom', { v: editingFrom })}</span>{/if}{/snippet}
          <p class="xs faint no-margin">{t('rd.previewHint')}</p>
          <div class="field"><FieldLabel for="rd-layout" help={t('help.rd.layout')}>{t('rd.layout')}</FieldLabel>
            <textarea id="rd-layout" class="textarea mono editor" rows="18" bind:value={layoutText} spellcheck="false" aria-invalid={layout.error ? 'true' : undefined}></textarea>
            {#if layout.error}<span class="error">{t('rd.invalidJson', { msg: layout.error })}</span>{/if}</div>
          <div class="field"><FieldLabel for="rd-data" help={t('help.rd.data')}>{t('rd.data')}</FieldLabel>
            <textarea id="rd-data" class="textarea mono" rows="6" bind:value={dataText} spellcheck="false" aria-invalid={data.error ? 'true' : undefined}></textarea>
            {#if data.error}<span class="error">{t('rd.invalidJson', { msg: data.error })}</span>{/if}</div>
          {#if session.isAdmin}<div class="field"><span class="small field-label">{t('rd.keepSample')}<HelpTip text={t('help.rd.keepSample')} /></span><Switch checked={keepSample} label={t('rd.keepSample')} onchange={(next) => { keepSample = next; }} /><span class="hint">{t(hasSample ? 'rd.sampleLoaded' : 'rd.sampleHint')}</span></div>{/if}
          {#if session.isAdmin}<div class="field"><FieldLabel for="rd-note" help={t('help.rd.note')}>{t('rd.note')}</FieldLabel><input id="rd-note" class="input" bind:value={note} maxlength="500" /><span class="hint">{t('rd.noteHint')}</span></div>{/if}
          {#if problems.length}
            <div class="problems" role="alert">
              <p class="small danger-text no-margin"><strong>{t('rd.errors')}</strong></p>
              <ul class="small no-margin">{#each problems as p, i (i)}<li>{#if p.path}<code>{p.path}</code> {/if}{p.message}</li>{/each}</ul>
            </div>
          {/if}
        </Panel>

        <Panel title={t('rd.versions')} flush>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('rd.version')}</th><th>{t('rd.note')}</th><th class="hide-m">{t('common.created')}</th><th></th></tr></thead>
            <tbody>
              {#each versions as v (v.version)}
                <tr>
                  <td class="mono">v{v.version}</td>
                  <td class="small truncate note">{v.note || '–'}</td>
                  <td class="hide-m small"><Time value={v.createdAt} /><div class="xs faint mono">{v.createdBy}</div></td>
                  <td class="right"><button class="btn sm ghost" onclick={() => { if (edited) replacing = v.version; else open(v.version); }}>{t('rd.loadVersion')}</button></td>
                </tr>
              {/each}
            </tbody>
          </table></div>
        </Panel>
      </div>
    </div>
  {/if}
</Page>

<TemplateForm {failure} open={editOpen} initial={x} {busy} onsubmit={describe} onclose={() => { editOpen = false; }} />
<PageNumbersForm open={pageNumbersOpen} current={layout.value?.pageNumbers ?? null} onsubmit={applyPageNumbers} onclose={() => { pageNumbersOpen = false; }} />
<RenderForm {failure} open={queueOpen} template={id} version={x?.latestVersion ?? 1} dataText={dataText} {busy} onsubmit={queue} onclose={() => { queueOpen = false; }} />
<Confirm {failure} open={confirm === 'publish'} title={t('rd.publish')} message={t('rd.publishDesc', { n: (x?.latestVersion ?? 0) + 1 })} confirmLabel={t('rd.publish')} {busy} onconfirm={publish} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={replacing !== null} title={t('rd.loadVersion')} message={t('rd.loadOverEdits', { v: replacing ?? '' })} danger confirmLabel={t('rd.loadVersion')} onconfirm={() => { if (replacing !== null) open(replacing); }} oncancel={() => { replacing = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('rd.delete')} message={t('rd.deleteDesc')} danger typeWord={x?.name} confirmLabel={t('common.delete')} {busy} onconfirm={remove} oncancel={() => { confirm = null; }} />

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (min-width: 1101px) { .layout.two { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }
  .editor { font-size: .8rem; line-height: 1.45; }
  .field-label { font-weight: 550; color: var(--text-2); }
  .no-margin { margin: 0; }
  .note { max-width: 200px; }
  .problems { border: 1px solid var(--danger); border-radius: var(--radius-sm); padding: 10px 12px; }
  .problems ul { padding-left: 18px; margin-top: 6px; }
</style>
