<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * History and comments of one key, loaded on demand (a button opens each; nothing polls): newest
   * first with LoadMore. A comment has a text and an optional media id of a screenshot; deleting one
   * goes through Confirm (the service allows the author or an admin key).
   */
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Time from '#lib/components/Time.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import { api } from '#lib/client/api.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ base: string, keyName: string, locales: string[], admin: boolean }} base is the namespace URL (`/services/<sid>/atc-content/namespaces/<ns>`) */
  let { base, keyName, locales, admin } = $props();
  const failure = new DialogError();
  const url = $derived(`${base}/keys/${encodeURIComponent(keyName)}`);
  /** @type {'history'|'comments'|''} */ let tab = $state('');

  // ---- history
  let locale = $state('');
  const history = new Paged(() => `${url}/history?limit=20${locale ? `&locale=${encodeURIComponent(locale)}` : ''}`, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));

  // ---- comments
  const comments = new Paged(() => `${url}/comments?limit=20`, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  /** @param {'history'|'comments'} which */
  function open(which) {
    tab = tab === which ? '' : which;
    if (tab === 'history') void history.load();
    if (tab === 'comments') void comments.load();
  }
  // A key switch (the dialog is reused) closes the panels.
  $effect(() => { keyName; tab = ''; history.reset(); comments.reset(); locale = ''; });

  let text = $state('');
  let mediaId = $state('');
  let saving = $state(false);
  /** @type {HTMLFormElement|undefined} */ let formEl = $state();
  async function addComment() {
    if (!text.trim()) return;
    saving = true;
    try {
      await api.post(`${url}/comments`, { text: text.trim(), ...(mediaId.trim() ? { mediaId: mediaId.trim() } : {}) });
      text = ''; mediaId = ''; toasts.ok(t('ct.commentAdded')); await comments.load();
    } catch (e) { failure.show(e); } finally { saving = false; }
  }
  /** @type {any} */ let doomed = $state(null);
  async function removeComment() {
    saving = true;
    try { await api.delete(`${url}/comments/${doomed.id}`); toasts.ok(t('ct.commentDeleted')); doomed = null; await comments.load(); }
    catch (e) { failure.show(e); } finally { saving = false; }
  }
</script>

<div class="stack activity">
  <div class="row wrap">
    <button type="button" class="btn sm" aria-pressed={tab === 'history'} onclick={() => open('history')}><Icon name="history" size={14} /> {t('ct.history')}</button>
    <button type="button" class="btn sm" aria-pressed={tab === 'comments'} onclick={() => open('comments')}><Icon name="mail" size={14} /> {t('ct.comments')}</button>
  </div>

  {#if tab === 'history'}
    <div class="row wrap">
      <select id="ka-locale" class="select fit" bind:value={locale} onchange={() => history.load()} aria-label={t('ct.locale')}><option value="">{t('ct.allLocales')}</option>{#each locales as l (l)}<option value={l}>{l}</option>{/each}</select><HelpTip text={t('help.ct.historyLocale')} for="ka-locale" />
    </div>
    {#if history.error}<ErrorBox error={history.error} onretry={() => history.load()} />
    {:else if history.loading && !history.items.length}<Skeleton rows={3} />
    {:else if !history.items.length}<Empty icon="history" title={t('ct.noHistory')} desc={t('ct.noHistoryDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('ct.when')}</th><th>{t('ct.locale')}</th><th>{t('ct.change')}</th><th>{t('ct.value')}</th></tr></thead>
        <tbody>
          {#each history.items as h (h.id)}
            <tr>
              <td class="small"><Time value={h.at} /><div class="xs faint mono">{h.actor}</div></td>
              <td><code>{h.locale}</code></td>
              <td><span class="badge plain">{t(`ct.reason.${h.reason}`)}</span></td>
              <td class="small val">{#if h.value === null}<span class="faint">{t('ct.removed')}</span>{:else}{h.value}{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table></div>
      <LoadMore list={history} />
    {/if}
  {/if}

  {#if tab === 'comments'}
    {#if admin}
      <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); void addComment(); }}>
        <div class="field"><FieldLabel for="ka-text" help={t('help.ct.commentText')}>{t('ct.commentText')}</FieldLabel><textarea id="ka-text" class="textarea" rows="2" bind:value={text} maxlength="2000" required></textarea></div>
        <div class="field"><FieldLabel for="ka-media" help={t('help.ct.commentMedia')}>{t('ct.commentMedia')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="ka-media" class="input mono" bind:value={mediaId} maxlength="128" pattern={'[A-Za-z0-9][A-Za-z0-9_\\-]{0,127}'} placeholder="file_…" /></div>
        <div><button type="submit" class="btn sm primary" disabled={saving || !text.trim()}>{t('ct.addComment')}</button></div>
      </form>
    {/if}
    {#if comments.error}<ErrorBox error={comments.error} onretry={() => comments.load()} />
    {:else if comments.loading && !comments.items.length}<Skeleton rows={3} />
    {:else if !comments.items.length}<Empty icon="mail" title={t('ct.noComments')} desc={t('ct.noCommentsDesc')} />
    {:else}
      <ul class="comments">
        {#each comments.items as c (c.id)}
          <li>
            <div class="row"><span class="mono small">{c.author}</span><span class="xs faint"><Time value={c.createdAt} /></span><span class="grow"></span>{#if admin}<button type="button" class="btn sm ghost" onclick={() => { doomed = c; }} aria-label={t('common.delete')} title={t('common.delete')}><Icon name="trash" size={14} /></button>{/if}</div>
            <p class="small body">{c.text}</p>
            {#if c.mediaId}<p class="xs faint">{t('ct.commentMedia')}: <span class="mono">{c.mediaId}</span></p>{/if}
          </li>
        {/each}
      </ul>
      <LoadMore list={comments} />
    {/if}
  {/if}
</div>

<Confirm {failure} open={doomed !== null} title={t('ct.deleteComment')} message={t('ct.deleteCommentDesc')} danger confirmLabel={t('common.delete')} busy={saving} onconfirm={removeComment} oncancel={() => { doomed = null; }} />

<style>
  .activity { border-top: 1px solid var(--border); padding-top: 12px; }
  .val { max-width: 280px; word-break: break-word; }
  .comments { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .comments li { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px 10px; }
  .body { margin: 4px 0; white-space: pre-wrap; word-break: break-word; }
  button[aria-pressed="true"] { background: var(--surface-2); }
</style>
