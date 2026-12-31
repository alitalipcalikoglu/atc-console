<script>
  import { Changes } from '#lib/client/changes.js';
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /**
   * Notify's e-mail templates: the ones shipped in code and the operator templates stored in the
   * database. An operator template with a code template's name overrides it; deleting the override
   * brings the code template back.
   */
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import { untrack } from 'svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const session = useSession();
  const base = $derived(`/services/${sid}/atc-notify/templates`);
  const list = new Resource(() => api.get(base));
  $effect(() => { sid; untrack(() => list.load()); });
  const items = $derived(/** @type {any[]} */ (/** @type {any} */ (list.data)?.items ?? []));
  const NAME_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;

  // Editor: one dialog for "create", "override a code template" and "edit an operator template".
  /** @type {'create'|'edit'|null} */ let mode = $state(null);
  let busy = $state(false);
  let name = $state('');
  let description = $state('');
  let appName = $state('');
  let subject = $state('');
  let title = $state('');
  let paragraphs = $state('');
  let buttonLabel = $state('');
  let buttonUrl = $state('');
  let footnote = $state('');
  let schemaText = $state('{ "type": "object" }');
  let sampleText = $state('{}');
  let jsonError = $state('');
  /** @type {{ version: number, createdBy: string, createdAt: string }[]} */ let versions = $state([]);
  const paragraphList = $derived(paragraphs.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean));
  const valid = $derived(NAME_RE.test(name) && description.trim() && appName.trim() && subject.trim() && title.trim() && paragraphList.length > 0 && (!buttonLabel.trim() === !buttonUrl.trim()));
  /** @param {any} tpl */
  function fill(tpl) {
    name = tpl?.name ?? ''; description = tpl?.description ?? '';
    const c = tpl?.content ?? {};
    appName = c.appName ?? ''; subject = c.subject ?? ''; title = c.title ?? ''; paragraphs = (c.paragraphs ?? []).join('\n\n');
    buttonLabel = c.button?.label ?? ''; buttonUrl = c.button?.url ?? ''; footnote = c.footnote ?? '';
    schemaText = JSON.stringify(tpl?.schema ?? { type: 'object' }, null, 2); sampleText = JSON.stringify(tpl?.sample ?? {}, null, 2); jsonError = '';
  }
  function openCreate() { fill(null); versions = []; mode = 'create'; }
  /** @param {any} tpl */
  async function openEdit(tpl) {
    if (tpl.source === 'db') {
      try { const d = /** @type {any} */ (await api.get(`${base}/${encodeURIComponent(tpl.name)}`)); fill(d.template); opened = body(); versions = d.versions ?? []; mode = 'edit'; } catch (e) { failure.show(e); }
    } else {
      // A code template exposes only its descriptor; the override starts from its name, description and schema.
      fill({ name: tpl.name, description: tpl.description, schema: tpl.schema }); versions = []; mode = 'create';
    }
  }
  /** What the edit dialog would have sent when it opened. @type {Record<string, unknown>} */
  let opened = {};
  function body() {
    /** @type {Record<string, unknown>} */ const content = { appName: appName.trim(), subject: subject.trim(), title: title.trim(), paragraphs: paragraphList };
    if (buttonLabel.trim()) content.button = { label: buttonLabel.trim(), url: buttonUrl.trim() };
    if (footnote.trim()) content.footnote = footnote.trim();
    return { description: description.trim(), schema: JSON.parse(schemaText), content, sample: JSON.parse(sampleText) };
  }
  async function save() {
    let payload;
    try { payload = body(); jsonError = ''; } catch { jsonError = t('notify.invalidJson'); return; }
    busy = true;
    try {
      if (mode === 'create') await api.post(base, { name, ...payload });
      else {
        const patch = Changes.of(payload, opened);
        if (!Object.keys(patch).length) { toasts.info(t('common.noChanges')); mode = null; return; }
        await api.patch(`${base}/${encodeURIComponent(name)}`, patch);
      }
      toasts.ok(t('notify.tplSaved')); mode = null; await list.load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @type {any|null} */ let deleting = $state(null);
  async function remove() {
    if (!deleting) return;
    busy = true;
    try { await api.delete(`${base}/${encodeURIComponent(deleting.name)}`); toasts.ok(t('notify.tplDeleted')); deleting = null; await list.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  const tone = (/** @type {any} */ x) => (x.overrides ? 'override' : x.source === 'db' ? 'active' : 'default');
</script>

<Page help={t('help.page.notifyTemplates')} docs={sid} title={t('notify.templates')} desc={t('notify.tplDesc')} back="/atc-notify/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={openCreate} aria-label={t('notify.tplCreate')} title={t('notify.tplCreate')}><Icon name="plus" size={16} /><span class="hide-m"> {t('notify.tplCreate')}</span></button>{/if}
    <RefreshButton onclick={() => list.load()} />
  {/snippet}
  <Panel title={t('notify.templates')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.data}<Skeleton rows={5} />
    {:else if !items.length}<Empty icon="file" title={t('notify.tplEmpty')} desc={t('notify.tplEmptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('common.name')}</th><th class="hide-m">{t('notify.tplDescription')}</th><th>{t('notify.source')}</th><th class="num hide-m">{t('notify.tplVersion')}</th><th></th></tr></thead>
        <tbody>{#each items as x (x.name)}
          <LinkRow onopen={() => (session.isAdmin ? openEdit(x) : undefined)} primaryClass="mono">
            {#snippet primary()}{x.name}{/snippet}
            <td class="hide-m truncate small muted cap-4xl" title={x.description}>{x.description}</td>
            <td><StatusBadge status={tone(x)} label={t(x.overrides ? 'notify.src.override' : `notify.src.${x.source}`)} /></td>
            <td class="num hide-m">{x.version ?? '–'}</td>
            <td class="nowrap">{#if session.isAdmin}
              <button class="btn sm" onclick={(e) => { e.stopPropagation(); openEdit(x); }}>{x.source === 'db' ? t('notify.tplEdit') : t('notify.tplOverride')}</button>
              {#if x.source === 'db'}<button class="btn sm danger" onclick={(e) => { e.stopPropagation(); deleting = x; }} aria-label={t('common.delete')} title={t('common.delete')}><Icon name="trash" size={14} /></button>{/if}
            {/if}</td>
          </LinkRow>
        {/each}</tbody>
      </table></div>
    {/if}
  </Panel>
</Page>

<Dialog {failure} help={t('help.dialog.notifyTemplate')} open={mode !== null} title={mode === 'edit' ? t('notify.tplEdit') : t('notify.tplCreate')} onclose={() => { mode = null; }} wide>
  <div class="stack">
    <div class="field"><FieldLabel for="tp-name" help={t('help.notify.tplName')}>{t('common.name')}</FieldLabel><input id="tp-name" class="input mono" bind:value={name} disabled={mode === 'edit'} placeholder="order-shipped" aria-invalid={name && !NAME_RE.test(name) ? 'true' : undefined} /></div>
    <div class="field"><FieldLabel for="tp-desc" help={t('help.notify.tplDescription')}>{t('notify.tplDescription')}</FieldLabel><input id="tp-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="two">
      <div class="field"><FieldLabel for="tp-app" help={t('help.notify.tplAppName')}>{t('notify.tplAppName')}</FieldLabel><input id="tp-app" class="input" bind:value={appName} maxlength="200" /></div>
      <div class="field"><FieldLabel for="tp-subject" help={t('help.notify.tplSubject')}>{t('notify.tplSubject')}</FieldLabel><input id="tp-subject" class="input" bind:value={subject} maxlength="500" /></div>
    </div>
    <div class="field"><FieldLabel for="tp-title" help={t('help.notify.tplTitle')}>{t('notify.tplTitle')}</FieldLabel><input id="tp-title" class="input" bind:value={title} maxlength="500" /></div>
    <div class="field"><FieldLabel for="tp-paragraphs" help={t('help.notify.tplParagraphs')}>{t('notify.tplParagraphs')}</FieldLabel><textarea id="tp-paragraphs" class="textarea" rows="6" bind:value={paragraphs}></textarea></div>
    <div class="two">
      <div class="field"><FieldLabel for="tp-btn-label" help={t('help.notify.tplButton')}>{t('notify.tplButtonLabel')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="tp-btn-label" class="input" bind:value={buttonLabel} maxlength="120" /></div>
      <div class="field"><FieldLabel for="tp-btn-url" help={t('help.notify.tplButton')}>{t('notify.tplButtonUrl')}</FieldLabel><input id="tp-btn-url" class="input mono" bind:value={buttonUrl} placeholder="https://example.com/orders/123" maxlength="2048" /></div>
    </div>
    <div class="field"><FieldLabel for="tp-footnote" help={t('help.notify.tplFootnote')}>{t('notify.tplFootnote')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="tp-footnote" class="input" bind:value={footnote} maxlength="1000" /></div>
    <div class="two">
      <div class="field"><FieldLabel for="tp-schema" help={t('help.notify.tplSchema')}>{t('notify.tplSchema')}</FieldLabel><textarea id="tp-schema" class="textarea mono" rows="6" bind:value={schemaText}></textarea></div>
      <div class="field"><FieldLabel for="tp-sample" help={t('help.notify.tplSample')}>{t('notify.tplSample')}</FieldLabel><textarea id="tp-sample" class="textarea mono" rows="6" bind:value={sampleText} aria-invalid={jsonError ? 'true' : undefined}></textarea>{#if jsonError}<span class="error">{jsonError}</span>{/if}</div>
    </div>
    {#if versions.length}
      <div class="small muted">{t('notify.tplVersions')}: {#each versions as v, i (v.version)}{#if i}, {/if}<span>v{v.version} · <code>{v.createdBy}</code> · <Time value={v.createdAt} /></span>{/each}</div>
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => { mode = null; }}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={save} disabled={busy || !valid}>{t('common.save')}</button>
  {/snippet}
</Dialog>

<Confirm {failure} open={deleting !== null} title={t('notify.tplDelete')} message={t(deleting?.overrides ? 'notify.tplDeleteOverrideDesc' : 'notify.tplDeleteDesc', { name: deleting?.name ?? '' })} danger typeWord={deleting?.name} confirmLabel={t('common.delete')} {busy} onconfirm={remove} oncancel={() => { deleting = null; }} />

<style>
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
  .two > * { min-width: 0; }
</style>
