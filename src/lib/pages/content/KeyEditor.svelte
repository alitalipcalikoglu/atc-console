<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Create a key or edit one key's description and per-locale values; only changed locales are sent. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import KeyActivity from './KeyActivity.svelte';
  import MemorySuggestions from './MemorySuggestions.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sid: string, base: string, ns: any, entry?: any, busy?: boolean, admin?: boolean, canMt?: boolean, onsubmit: (key: string, body: { description?: string, values?: Record<string, string|null> }) => void, ondelete?: () => void, onreview?: (locale: string, decision: 'approve'|'reject', value: string) => void, onassign?: (locale: string, assignee: string|null) => void, onmt?: (locale: string) => void, onclose: () => void }} */
  let { open, sid, base, ns, entry = null, busy = false, admin = false, canMt = false, onsubmit, ondelete, onreview, onassign, onmt, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let key = $state('');
  let description = $state('');
  /** @type {Record<string, string>} */ let values = $state({});
  /** @type {Record<string, string>} */ let assignees = $state({});
  $effect(() => {
    if (!open) return;
    key = entry?.key ?? '';
    description = entry?.description ?? '';
    assignees = Object.fromEntries(Object.entries(entry?.review ?? {}).map(([l, r]) => [l, /** @type {any} */ (r).assignee ?? '']));
    values = Object.fromEntries((ns?.locales ?? []).map((/** @type {any} */ l) => [l.locale, entry?.values?.[l.locale] ?? '']));
  });
  // Default locale first: it is the source the others are checked against.
  const locales = $derived(/** @type {string[]} */ ((ns?.locales ?? []).map((/** @type {any} */ l) => l.locale).sort((/** @type {string} */ a, /** @type {string} */ b) => Number(b === ns.defaultLocale) - Number(a === ns.defaultLocale))));
  const placeholders = $derived([...new Set(Array.from((values[ns?.defaultLocale] ?? '').matchAll(/\{\s*([A-Za-z_][A-Za-z0-9_]{0,63})\s*[,}]/g), (m) => m[1]))].sort());
  /** @param {string} l */
  const changed = (l) => (values[l] ?? '') !== (entry?.values?.[l] ?? '');
  function submit() {
    /** @type {Record<string, string|null>} */ const patch = {};
    for (const l of locales) if (changed(l)) patch[l] = values[l] === '' ? null : values[l];
    onsubmit(entry ? entry.key : key.trim(), {
      ...(description.trim() !== (entry?.description ?? '') ? { description: description.trim() } : {}),
      ...(Object.keys(patch).length ? { values: patch } : {}),
    });
  }
</script>

<Dialog {failure} help={t('help.dialog.ctKey')} {open} title={entry ? entry.key : t('ct.addKey')} {onclose} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !entry}
      <div class="field"><FieldLabel for="ck-key" help={t('help.ct.key')}>{t('ct.key')}</FieldLabel><input id="ck-key" class="input mono" bind:value={key} required maxlength="128" pattern={'[a-z0-9][a-z0-9._\\-]{0,127}'} placeholder="cart.items" /><span class="hint">{t('ct.keyHint')}</span></div>
    {/if}
    <div class="field"><FieldLabel for="ck-desc" help={t('help.ct.keyDescription')}>{t('ct.description')}</FieldLabel><input id="ck-desc" class="input" bind:value={description} maxlength="500" /></div>
    <p class="xs faint">{t('ct.placeholdersHint', { p: placeholders.length ? placeholders.map((p) => `{${p}}`).join(' ') : t('ct.noPlaceholders') })} {t('ct.emptyMeansNone')}</p>
    {#each locales as l (l)}
      <div class="field"><FieldLabel for="ck-{l}" help={t('help.ct.value')}>{l}{#if l === ns.defaultLocale}<span class="faint note">({t('ct.default')})</span>{/if}{#if entry?.mismatched?.includes(l)}<span class="danger-text xs note">· {t('ct.mismatch')}</span>{/if}</FieldLabel>
        <textarea id="ck-{l}" class="textarea" rows="2" bind:value={values[l]} maxlength="100000"></textarea>
        {#if entry?.review?.[l]}{const r = $derived(entry.review[l])}
          <div class="row xs wrap tight">
            <StatusBadge status={r.state} label={t(`ct.rv.${r.state}`)} />
            {#if r.by}<span class="faint">{r.by}{#if r.note} · {r.note}{/if}</span>{/if}
            {#if onreview && !changed(l) && r.state !== 'approved'}<button type="button" class="btn sm" onclick={() => onreview(l, 'approve', entry.values[l])} disabled={busy}>{t('ct.approve')}</button>{/if}
            {#if onreview && !changed(l) && r.state !== 'rejected'}<button type="button" class="btn sm" onclick={() => onreview(l, 'reject', entry.values[l])} disabled={busy}>{t('ct.reject')}</button>{/if}
            {#if entry.origin?.[l] === 'mt'}<StatusBadge status="mt" />{/if}
          </div>
          {#if onassign}
            <div class="row wrap xs tight">
              <input id="ck-as-{l}" class="input assignee" bind:value={assignees[l]} maxlength="64" pattern={'[A-Za-z0-9][A-Za-z0-9._@\\-]{0,63}'} placeholder={t('ct.assignee')} aria-label={t('ct.assignee')} /><HelpTip text={t('help.ct.assignee')} for="ck-as-{l}" />
              <button type="button" class="btn sm" onclick={() => onassign(l, (assignees[l] ?? '').trim() || null)} disabled={busy || (assignees[l] ?? '').trim() === (r.assignee ?? '')}>{(assignees[l] ?? '').trim() ? t('ct.assign') : t('ct.unassign')}</button>
            </div>
          {:else if r.assignee}<span class="xs faint">{t('ct.assignedTo', { a: r.assignee })}</span>{/if}
        {/if}
        {#if l !== ns.defaultLocale && (values[ns.defaultLocale] ?? '').trim()}
          <div class="row wrap suggest">
            <MemorySuggestions {sid} self={entry ? `${ns.name}/${entry.key}` : ''} source={ns.defaultLocale} target={l} text={values[ns.defaultLocale] ?? ''} onuse={(v) => { values[l] = v; }} />
            {#if entry && canMt && onmt}<button type="button" class="btn sm" onclick={() => onmt(l)} disabled={busy || changed(ns.defaultLocale)}>{t('ct.mt')}</button>{/if}
          </div>
        {/if}</div>
    {/each}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#if entry}<KeyActivity {base} keyName={entry.key} locales={locales} {admin} />{/if}
  {#snippet footer()}
    {#if entry && ondelete}<button class="btn danger" onclick={ondelete} disabled={busy}>{t('ct.deleteKey')}</button><span class="grow"></span>{/if}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || (!entry && !key.trim())}>{entry ? t('common.save') : t('ct.addKey')}</button>
  {/snippet}
</Dialog>

<style>
  .note { margin-left: 6px; }
  .assignee { width: 200px; }
  .suggest { gap: 6px; align-items: flex-start; }
</style>
