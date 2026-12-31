<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Page from '#lib/components/Page.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import ServiceTabs from '#lib/components/ServiceTabs.svelte';
  import AutoRefresh from '#lib/components/AutoRefresh.svelte';
  import PollStats from '#lib/components/PollStats.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Tags from '#lib/components/Tags.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { ErrorText } from '#lib/client/error-text.js';
  import { poller } from '#lib/client/poller.svelte.js';
  import { api } from '#lib/client/api.js';
  import { ChunkedUpload } from '#lib/client/chunked-upload.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { page as route } from '$app/state';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { services } from '#lib/client/services.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const service = $derived(poller.for(sid));
  $effect(() => service.subscribe(() => Promise.all([list.load(), summary.load(), usage.load()])));
  const refreshNow = () => service.trigger();
  const fmt = $derived(new Fmt(i18n.lang));
  /** @type {'grid'|'list'} */
  let view = $state(/** @type {'grid'|'list'} */ ((() => { try { return localStorage.getItem('console.media.view') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; } })()));
  $effect(() => { try { localStorage.setItem('console.media.view', view); } catch { /* ignore */ } });
  const base = $derived(`/services/${sid}/atc-media`);
  // Filters travel in the URL; media combines them with AND. `trash` lists soft-deleted files instead of live ones.
  const params = route.url.searchParams;
  let owner = $state(params.get('owner') ?? '');
  let q = $state(params.get('q') ?? '');
  let mime = $state(params.get('mime') ?? '');
  let tag = $state(params.get('tag') ?? '');
  let trash = $state(params.get('deleted') === 'true');
  // An end user's id is a customer reference: it filters the list and is never written into the page address.
  let endUser = $state('');
  let unassigned = $state(params.get('unassigned') === 'true');
  const END_USER_RE = /^[A-Za-z0-9._:@|-]{1,128}$/;
  const MIME_RE = /^[a-z]+\/[a-z0-9.+-]+$/;
  const TAG_RE = /^[^\s,\p{C}][^,\p{C}]{0,39}$/u;
  const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf', 'text/csv'];
  const filterQuery = $derived([
    trash ? '&deleted=true' : '',
    /^[A-Za-z0-9_.-]{1,64}$/.test(owner.trim()) ? `&owner=${encodeURIComponent(owner.trim())}` : '',
    q.trim() ? `&q=${encodeURIComponent(q.trim().slice(0, 120))}` : '',
    MIME_RE.test(mime.trim()) ? `&mime=${encodeURIComponent(mime.trim())}` : '',
    TAG_RE.test(tag.trim()) ? `&tag=${encodeURIComponent(tag.trim())}` : '',
    unassigned ? '&unassigned=true' : END_USER_RE.test(endUser.trim()) ? `&endUser=${encodeURIComponent(endUser.trim())}` : '',
  ].join(''));
  const filtered = $derived(Boolean(owner.trim() || q.trim() || mime.trim() || tag.trim() || endUser.trim() || unassigned));
  function clearFilters() { owner = ''; q = ''; mime = ''; tag = ''; endUser = ''; unassigned = false; }
  const summary = new Resource(() => api.get(`/services/${sid}/status`));
  /** What the console's own key stores, and its limits; other keys have their own. */
  const usage = new Resource(() => api.get(`${base}/usage`));
  const u = $derived(/** @type {any} */ (usage.data));
  const list = new Paged(() => filterQuery, (query, cursor) => api.get(`${base}/files?limit=48${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const timer = new FilterTimer(250);
  $effect(() => { filterQuery; Navigation.replaceQuery(route.url, { deleted: trash ? 'true' : '', owner: owner.trim(), q: q.trim(), mime: mime.trim(), tag: tag.trim(), unassigned: unassigned ? 'true' : '' }); timer.schedule(() => list.load()); return () => timer.cancel(); });
  $effect(() => { summary.load(); usage.load(); });
  // Trash actions: restore brings a file back; purge removes row, tags and unshared bytes for good.
  let busy = $state(false);
  /** @type {any|null} */ let purging = $state(null);
  /** @param {any} f */
  async function restore(f) {
    busy = true;
    try { await api.post(`${base}/files/${f.id}/restore`); list.items = list.items.filter((x) => x.id !== f.id); toasts.ok(t('media.restored')); summary.load(); usage.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  async function purge() {
    if (!purging) return;
    busy = true;
    const id = purging.id;
    try { await api.delete(`${base}/files/${id}?permanent=true`); list.items = list.items.filter((x) => x.id !== id); toasts.ok(t('media.purged')); purging = null; summary.load(); usage.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }

  // Upload
  /** @type {'public'|'private'} */ let visibility = $state('private');
  /** Tags for the next uploads, edited as chips. @type {string[]} */ let uploadTags = $state([]);
  let dragging = $state(false);
  /** @type {{ name: string, progress: number, chunked: boolean, error?: string }[]} */ let uploads = $state([]);
  /** @type {HTMLInputElement|undefined} */ let picker = $state();
  /** Set when an upload was refused because nothing more fits. @type {{ message: string, skipped: number }|null} */ let storageFull = $state(null);
  /** @param {FileList|File[]|null|undefined} files */
  async function uploadFiles(files) {
    if (!files?.length) return;
    storageFull = null;
    const queue = Array.from(files);
    for (const [position, file] of queue.entries()) {
      const chunked = file.size > ChunkedUpload.THRESHOLD;
      /** @type {{ name: string, progress: number, chunked: boolean, error?: string }} */
      const entry = $state({ name: file.name, progress: 0, chunked });
      uploads = [...uploads, entry];
      try {
        const tags = uploadTags.length ? `&tags=${encodeURIComponent(uploadTags.join(','))}` : '';
        const r = chunked
          ? await new ChunkedUpload(base).run(file, { visibility, name: file.name, tags: uploadTags }, (f) => { entry.progress = f; })
          : await api.upload(`${base}/files?visibility=${visibility}&name=${encodeURIComponent(file.name)}${tags}`, file, (f) => { entry.progress = f; });
        if (!trash) list.items = [r.file, ...list.items];
        toasts.ok(t('media.uploaded', { name: r.file.name })); summary.load(); usage.load();
        uploads = uploads.filter((u) => u !== entry);
      } catch (e) {
        entry.error = ErrorText.of(e, t('common.error'));
        failure.show(e);
        // A full storage takes none of the remaining files either.
        if (ChunkedUpload.isFull(e)) { storageFull = { message: entry.error, skipped: queue.length - position - 1 }; break; }
      }
    }
  }
  const isImage = (/** @type {any} */ f) => /^image\//.test(f.mime) && f.mime !== 'image/svg+xml';
  const svc = $derived(services.get(sid));
  const m = $derived(summary.data?.summary);
</script>

<Page help={t('help.page.media')} docs={sid} title={svc?.label ?? t('media.title')} desc={t('media.desc')}>
  {#snippet actions()}
    <AutoRefresh {sid} />
    <button class="btn" aria-pressed={trash} onclick={() => { trash = !trash; }} aria-label={t('media.trash')} title={t('media.trash')}><Icon name="trash" size={16} /><span class="hide-m"> {t('media.trash')}</span></button>
    {#if !trash}<div class="seg" role="group" aria-label={t('media.view')}><button aria-pressed={view === 'grid'} onclick={() => { view = 'grid'; }} aria-label={t('media.grid')} title={t('media.grid')}><Icon name="grid" size={14} /><span class="menu-only">{t('media.grid')}</span></button><button aria-pressed={view === 'list'} onclick={() => { view = 'list'; }} aria-label={t('media.list')} title={t('media.list')}><Icon name="list" size={14} /><span class="menu-only">{t('media.list')}</span></button></div>{/if}
    <RowMenu label={t('common.actions')} items={[
      { label: t('media.quarantine'), icon: 'shield', run: () => Navigation.follow(`/atc-media/${sid}/quarantine`) },
      { label: t('outbox.title'), icon: 'webhook', run: () => Navigation.follow(`/atc-media/${sid}/dead-events`) },
    ]} />
    <RefreshButton onclick={refreshNow} disabled={service.inFlight} />
  {/snippet}
  <ServiceTabs type="atc-media" {sid} />
  <PollStats {sid} />
  <div class="grid stat-grid">
    <Stat label={t('media.files')} value={fmt.int(m?.files)} sub="{t('media.blobs')}: {fmt.int(m?.blobs)}" />
    <Stat label={t('media.stored')} value={fmt.bytes(m?.storedBytes)} />
    <Stat label={t('media.uploads')} value={fmt.int(m?.uploads)} />
    <Stat label={t('media.downloads')} value={fmt.int(m?.downloads)} />
    <Stat label={t('media.usage')} value={u ? fmt.bytes(u.usedBytes) : undefined} sub={u ? t('media.usageSub', { quota: u.quotaBytes === null ? t('media.unlimited') : fmt.bytes(u.quotaBytes), retained: fmt.bytes(u.retainedBytes), max: fmt.bytes(u.maxUploadBytes) }) : undefined} tone={u && u.quotaBytes !== null && u.usedBytes >= u.quotaBytes ? 'danger' : ''} />
  </div>

  {#if storageFull}
    <div class="block-end"><Notice tone="danger" icon="alert">{storageFull.message}{#if storageFull.skipped}&nbsp;{t('media.skipped', { n: storageFull.skipped })}{/if}</Notice></div>
  {/if}
  {#if session.isAdmin && !trash}
    <div class="dropzone {dragging ? 'active' : ''} block-end" role="button" tabindex="0" aria-label={t('media.upload')}
      ondragover={(e) => { e.preventDefault(); dragging = true; }} ondragleave={() => { dragging = false; }} ondrop={(e) => { e.preventDefault(); dragging = false; uploadFiles(e.dataTransfer?.files); }}
      onclick={() => picker?.click()} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker?.click(); } }}>
      <Icon name="upload" size={28} />
      <div class="drop-title">{t('media.dropHere')}<HelpTip text={t('help.media.upload')} for="media-upload" /></div>
      <div class="xs faint">{t('media.dropHint')}</div>
      <div class="row pick" role="presentation" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
        <span class="small muted">{t('media.visibility')}<HelpTip text={t('help.media.visibility')} />:</span>
        <div class="seg"><button aria-pressed={visibility === 'private'} onclick={() => { visibility = 'private'; }}>{t('media.private')}</button><button aria-pressed={visibility === 'public'} onclick={() => { visibility = 'public'; }}>{t('media.public')}</button></div>
      </div>
      <div class="row options" role="presentation" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
        <span class="small muted">{t('media.tags')}<HelpTip text={t('help.media.uploadTags')} for="media-upload-tags" />:</span>
        <Tags id="media-upload-tags" bind:tags={uploadTags} />
      </div>
      <input id="media-upload" data-help-group="media-upload" type="file" multiple class="sr-only" bind:this={picker} onchange={(e) => { uploadFiles(/** @type {HTMLInputElement} */ (e.currentTarget).files); /** @type {HTMLInputElement} */ (e.currentTarget).value = ''; }} />
    </div>
    {#each uploads as u (u)}
      <div class="card toolbar close"><div class="card-body row wrap"><Icon name="upload" size={16} /><span class="grow truncate">{u.name}</span>{#if u.chunked}<span class="xs faint hide-m">{t('media.chunked')}</span>{/if}{#if u.error}<span class="small danger-text upload-error">{u.error}</span>{:else}<div class="progress upload-bar"><div style="width:{Math.round(u.progress * 100)}%"></div></div>{/if}</div></div>
    {/each}
  {/if}

  <div class="filters toolbar">
    <div class="row"><input id="media-q" class="input grow" type="search" placeholder={t('media.search')} aria-label={t('media.search')} bind:value={q} /><HelpTip text={t('help.media.search')} for="media-q" /></div>
    <div class="row"><input id="media-mime" class="input grow mono" type="search" list="media-mimes" placeholder="image/png" aria-label={t('media.mimeFilter')} bind:value={mime} /><datalist id="media-mimes">{#each MIMES as m (m)}<option value={m}></option>{/each}</datalist><HelpTip text={t('help.media.mimeFilter')} for="media-mime" /></div>
    <div class="row"><input id="media-tag" class="input grow" type="search" placeholder={t('media.tagFilter')} aria-label={t('media.tagFilter')} bind:value={tag} /><HelpTip text={t('help.media.tagFilter')} for="media-tag" /></div>
    <div class="row"><input id="media-owner" class="input grow" type="search" placeholder={t('media.ownerFilter')} aria-label={t('media.ownerFilter')} bind:value={owner} /><HelpTip text={t('help.media.ownerFilter')} for="media-owner" /></div>
    <div class="row"><input id="media-enduser" class="input grow" type="search" placeholder={t('media.endUserFilter')} aria-label={t('media.endUserFilter')} bind:value={endUser} disabled={unassigned} maxlength="128" /><HelpTip text={t('help.media.endUserFilter')} for="media-enduser" /></div>
    <CheckField id="media-unassigned" bind:checked={unassigned} help={t('help.media.unassigned')}>{t('media.unassigned')}</CheckField>
    {#if filtered}<button class="btn" onclick={clearFilters}><Icon name="x" size={14} /> {t('common.clearFilters')}</button>{/if}
  </div>
  {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} boxed />
  {:else if list.loading && !list.items.length}<Skeleton rows={4} height={90} />
  {:else if !list.items.length}<div class="card"><Empty icon={trash ? 'trash' : 'image'} title={t(trash ? 'media.trashEmptyTitle' : 'media.emptyTitle')} desc={t(trash ? 'media.trashEmptyDesc' : filtered ? 'media.emptyFiltered' : 'media.emptyDesc')} /></div>
  {:else if trash}
    <div class="card flush"><div class="card-body"><div class="table-wrap"><table class="table">
      <thead><tr><th>{t('common.name')}</th><th class="hide-m">{t('common.type')}</th><th class="num">{t('common.size')}</th><th class="hide-m">{t('media.tags')}</th><th class="hide-m">{t('media.owner')}</th><th class="hide-m">{t('media.endUser')}</th><th>{t('media.deletedAt')}</th><th></th></tr></thead>
      <tbody>{#each list.items as f (f.id)}
        <tr>
          <td class="truncate cap-2xl" title={f.name}>{f.name}</td>
          <td class="mono small hide-m">{f.mime}</td><td class="num">{fmt.bytes(f.size)}</td>
          <td class="hide-m"><Tags tags={f.tags ?? []} /></td>
          <td class="mono xs hide-m">{f.owner ?? '–'}</td><td class="mono xs hide-m"><div class="truncate end-user" title={f.endUser ?? undefined}>{f.endUser ?? '–'}</div></td><td><Time value={f.deletedAt} /></td>
          <td class="nowrap">{#if session.isAdmin}
            <button class="btn sm" onclick={() => restore(f)} disabled={busy}><Icon name="undo" size={14} /> {t('media.restore')}</button>
            <button class="btn sm danger" onclick={() => { purging = f; }} disabled={busy} aria-label={t('media.purge')} title={t('media.purge')}><Icon name="trash" size={14} /><span class="hide-m"> {t('media.purge')}</span></button>
          {/if}</td>
        </tr>{/each}</tbody></table></div></div></div>
  {:else if view === 'grid'}
    <div class="file-grid">
      {#each list.items as f (f.id)}
        <button class="file-tile" onclick={() => Navigation.follow(`/atc-media/${sid}/files/${f.id}`)}>
          {#if isImage(f)}<img class="thumb" src="/api/services/{sid}/atc-media/files/{f.id}/bytes/thumb" alt="" loading="lazy" />
          {:else}<div class="thumb placeholder"><Icon name="file" size={32} /></div>{/if}
          <div class="truncate small tile-name" title={f.name}>{f.name}</div>
          <div class="row xs faint"><span>{fmt.bytes(f.size)}</span><span class="grow"></span><StatusBadge status={f.visibility} label={t(`media.${f.visibility}`)} /></div>
          {#if f.tags?.length}<div class="truncate xs muted follows closer" title={f.tags.join(', ')}>{f.tags.join(', ')}</div>{/if}
        </button>
      {/each}
    </div>
  {:else}
    <div class="card flush"><div class="card-body"><div class="table-wrap"><table class="table">
      <thead><tr><th></th><th>{t('common.name')}</th><th class="hide-m">{t('common.type')}</th><th class="num">{t('common.size')}</th><th class="hide-m">{t('media.dimensions')}</th><th>{t('media.visibility')}</th><th class="hide-m">{t('media.tags')}</th><th class="hide-m">{t('media.owner')}</th><th class="hide-m">{t('media.endUser')}</th><th class="hide-m">{t('common.created')}</th></tr></thead>
      <tbody>{#each list.items as f (f.id)}
        <LinkRow href={`/atc-media/${sid}/files/${f.id}`} primaryClass="truncate cap-2xl">
          {#snippet lead()}<td class="col-thumb">{#if isImage(f)}<img class="row-thumb" src="/api/services/{sid}/atc-media/files/{f.id}/bytes/thumb" alt="" width="36" height="36" loading="lazy" />{:else}<Icon name="file" />{/if}</td>{/snippet}
          {#snippet primary()}{f.name}{/snippet}
          <td class="mono small hide-m">{f.mime}</td><td class="num">{fmt.bytes(f.size)}</td>
          <td class="small muted hide-m">{f.width ? `${f.width}×${f.height}` : '–'}</td><td><StatusBadge status={f.visibility} label={t(`media.${f.visibility}`)} /></td>
          <td class="hide-m"><Tags tags={f.tags ?? []} onpick={(x) => { tag = x; }} /></td>
          <td class="mono xs hide-m">{f.owner ?? '–'}</td><td class="mono xs hide-m"><div class="truncate end-user" title={f.endUser ?? undefined}>{f.endUser ?? '–'}</div></td><td class="hide-m"><Time value={f.createdAt} /></td>
        </LinkRow>{/each}</tbody></table></div></div></div>
  {/if}
  <LoadMore {list} />
</Page>

<Confirm {failure} open={purging !== null} title={t('media.purge')} message={t('media.purgeDesc', { name: purging?.name ?? '' })} danger typeWord={purging?.name} confirmLabel={t('media.purge')} {busy} onconfirm={purge} oncancel={() => { purging = null; }} />

<style>
  .filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; align-items: center; }
  .filters > * { min-width: 0; }
  .end-user { max-width: 110px; }
  .upload-error { flex: 1 1 100%; }
  .drop-title { margin-top: 6px; font-weight: 600; }
  .pick { justify-content: center; margin-top: 12px; }
  .options { justify-content: center; margin-top: 10px; }
  .upload-bar { width: 160px; }
  .placeholder { display: grid; place-items: center; color: var(--text-3); }
  .tile-name { margin-top: 8px; font-weight: 550; }
  .col-thumb { width: 44px; }
  .row-thumb { border-radius: 6px; object-fit: cover; display: block; }
</style>
