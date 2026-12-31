<script>
  import ChangedElsewhere from '#lib/components/ChangedElsewhere.svelte';
  import { Changes } from '#lib/client/changes.js';
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import AuditLink from '#lib/components/AuditLink.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import Tags from '#lib/components/Tags.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  const res = new Resource(() => api.get(`/services/${sid}/atc-media/files/${id}`));
  $effect(() => { res.load(); });
  const f = $derived(/** @type {any} */ (res.data)?.file);
  const isImage = $derived(f && /^image\//.test(f.mime) && f.mime !== 'image/svg+xml');
  const base = $derived(`/services/${sid}/atc-media/files/${id}`);
  const notFound = $derived(/** @type {any} */ (res.error)?.status === 404);
  let busy = $state(false);
  /** @type {'delete'|'purge'|null} */ let confirm = $state(null);
  /** Visibility awaiting its confirmation. @type {'public'|'private'|null} */ let visibility = $state(null);
  async function setVisibility() { if (await run(() => api.patch(base, { visibility }), t('common.updated'))) visibility = null; }
  /** The tag editor's unsaved set, or null while it mirrors the file; saved as a whole set, the way media replaces tags. @type {string[]|null} */
  let edited = $state(null);
  /** The file's tags when the edit began: a different set stored since is shown before it is replaced. @type {string[]} */
  let editedFrom = $state.raw([]);
  const tagsMoved = $derived(edited !== null && !Changes.same(editedFrom, f?.tags ?? []));
  /** @param {string[]} next */
  function editTags(next) {
    if (edited === null) editedFrom = [...(f?.tags ?? [])];
    edited = next;
  }
  const tags = $derived(edited ?? /** @type {string[]} */ (f?.tags ?? []));
  const tagsDirty = $derived(edited !== null);
  let renameOpen = $state(false);
  let newName = $state('');
  let ttl = $state('900');
  /** @type {Record<string, { url: string, expiresAt: string|null }>|null} */
  let signed = $state(null);
  // ---- giving the file to another key or end user: a dialog collects the new owner, Confirm sends it
  let ownerOpen = $state(false);
  let newOwner = $state('');
  let newEndUser = $state('');
  /** @type {{ owner?: string, endUser: string|null }|null} */ let assigning = $state(null);
  const ownerValid = $derived(/^[A-Za-z0-9_-]{0,64}$/.test(newOwner.trim()) && /^[A-Za-z0-9._:@|-]{0,128}$/.test(newEndUser.trim()));
  const ownerChanged = $derived(Boolean(f) && ((newOwner.trim() && newOwner.trim() !== f.owner) || (newEndUser.trim() || null) !== (f.endUser ?? null)));
  function openOwner() { newOwner = f.owner ?? ''; newEndUser = f.endUser ?? ''; ownerOpen = true; }
  function chooseOwner() {
    assigning = { ...(newOwner.trim() && newOwner.trim() !== f.owner ? { owner: newOwner.trim() } : {}), endUser: newEndUser.trim() || null };
  }
  async function assign() {
    await run(async () => { await api.put(`${base}/owner`, assigning); ownerOpen = false; }, t('media.assigned'));
    assigning = null;
  }
  /** @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(fn, ok) { busy = true; try { await fn(); toasts.ok(ok); confirm = null; renameOpen = false; await res.load(); return true; } catch (e) { failure.show(e); return false; } finally { busy = false; } }
  /** The name without its extension: what the rename field starts with. */
  const stem = () => f.name.replace(/\.[^.]+$/, '');
  function rename() {
    if (newName.trim() === stem()) { toasts.info(t('common.noChanges')); renameOpen = false; return; }
    run(() => api.patch(base, { name: newName.trim() }), t('common.updated'));
  }
  async function sign() { try { signed = /** @type {any} */ (await api.post(`${base}/urls?ttl=${Number(ttl) || 900}`)).urls; } catch (e) { failure.show(e); } }
</script>

<Page help={t('help.page.mediaFile')} docs={sid} title={f?.name ?? t('media.file')} back="/atc-media/{sid}">
  {#snippet actions()}
    <AuditLink targetId={id} />
    {#if f && session.isAdmin}
      <button class="btn" onclick={() => { newName = stem(); renameOpen = true; }} disabled={busy}>{t('media.rename')}</button>
      <button class="btn" onclick={() => { visibility = f.visibility === 'public' ? 'private' : 'public'; }} disabled={busy}><Icon name={f.visibility === 'public' ? 'lock' : 'globe'} size={16} /> {f.visibility === 'public' ? t('media.private') : t('media.public')}</button>
      <button class="btn danger" onclick={() => { confirm = 'delete'; }} disabled={busy} aria-label={t('common.delete')} title={t('common.delete')}><Icon name="trash" size={16} /><span class="hide-m"> {t('common.delete')}</span></button>
      <RowMenu label={t('common.actions')} items={[
        { label: t('media.assign'), icon: 'users', disabled: busy, run: openOwner },
        { label: t('media.purge'), icon: 'x', danger: true, disabled: busy, run: () => { confirm = 'purge'; } },
      ]} />
    {/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}
    {#if notFound && session.isAdmin}
      <div class="card"><div class="card-body stack"><p>{t('common.notFoundDesc')}</p><div><button class="btn" onclick={() => run(() => api.post(`${base}/restore`), t('media.restored'))}><Icon name="refresh" size={16} /> {t('media.restore')}</button></div></div></div>
    {:else}<ErrorBox error={res.error} onretry={() => res.load()} boxed />{/if}
  {:else if !f}<Skeleton rows={6} height={60} />
  {:else}
    <div class="detail">
      <div class="card"><div class="card-body preview">
        {#if isImage}<img class="preview-image" src="/api/services/{sid}/atc-media/files/{id}/bytes/{f.width > 1600 ? 'large' : 'original'}" alt={f.name} />
        {:else}<Empty icon="file" title={t('media.noPreview')} desc={f.mime} />{/if}
      </div></div>
      <div class="stack">
        <div class="card"><div class="card-body">
          <div class="row wrap toolbar"><StatusBadge status={f.visibility} label={t(`media.${f.visibility}`)} /><span class="mono xs muted truncate">{f.id}</span><CopyButton text={f.id} /></div>
          <dl class="kv">
            <dt>{t('common.type')}</dt><dd class="mono small">{f.mime}</dd>
            <dt>{t('common.size')}</dt><dd>{fmt.bytes(f.size)}</dd>
            {#if f.width}<dt>{t('media.dimensions')}</dt><dd>{f.width} × {f.height}</dd>{/if}
            <dt>{t('media.owner')}</dt><dd class="mono small">{f.owner ?? '–'}</dd>
            <dt>{t('media.endUser')}</dt><dd class="mono small checksum">{f.endUser ?? '–'}</dd>
            <dt>{t('media.sha')}</dt><dd class="mono xs row break-all">{f.sha256}<CopyButton text={f.sha256} /></dd>
            <dt>{t('common.created')}</dt><dd><Time value={f.createdAt} mode="absolute" /></dd>
          </dl>
        </div></div>
        <Panel title={t('media.tags')}>
          {#snippet aside()}<div class="row"><HelpTip text={t('help.media.tags')} for="file-tags" />{#if session.isAdmin && tagsDirty}<button class="btn sm primary" onclick={() => run(async () => { await api.patch(base, { tags }); edited = null; }, t('media.tagsSaved'))} disabled={busy}>{t('common.save')}</button>{/if}</div>{/snippet}
          <div class="row wrap">
            {#if session.isAdmin}<Tags id="file-tags" bind:tags={() => tags, editTags} />
            {:else if tags.length}<Tags {tags} />
            {:else}<span class="small muted">{t('media.noTags')}</span>{/if}
          </div>
          {#if tagsMoved}<ChangedElsewhere value={(f.tags ?? []).join(', ')} ontake={() => { edited = null; }} />{/if}
        </Panel>
        <Panel title={t('media.urls')} flush>
          {#snippet aside()}{#if f.visibility === 'private'}<div class="row"><input id="media-ttl" class="input ttl" inputmode="numeric" bind:value={ttl} aria-label={t('media.ttl')} /><HelpTip text={t('help.media.ttl')} for="media-ttl" /><button class="btn sm primary" onclick={sign}><Icon name="link" size={14} /> {t('media.signedUrl')}</button></div>{/if}{/snippet}
          <div class="table-wrap"><table class="table"><tbody>
            {#each Object.entries(signed ?? f.urls) as [name, u] (name)}
              <tr><td class="col-ttl"><code>{name}</code></td><td class="mono xs link"><a href={u.url} target="_blank" rel="noopener" title={u.url}>{u.url.replace(/^https?:\/\/[^/]+/, '')}</a></td><td class="xs faint nowrap">{#if u.expiresAt}<Time value={u.expiresAt} />{/if}</td><td class="col-copy"><CopyButton text={u.url} /></td></tr>
            {/each}
          </tbody></table></div>
        </Panel>
      </div>
    </div>
  {/if}
</Page>

<Confirm {failure} open={visibility !== null} title={t(visibility === 'public' ? 'media.makePublic' : 'media.makePrivate')} message={t(visibility === 'public' ? 'media.makePublicDesc' : 'media.makePrivateDesc', { name: f?.name ?? '' })} irreversible={false} danger={visibility === 'public'} confirmLabel={t(visibility === 'public' ? 'media.makePublic' : 'media.makePrivate')} {busy} onconfirm={setVisibility} oncancel={() => { visibility = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('media.delete')} message={t('media.deleteDesc', { days: 7 })} danger irreversible={false} confirmLabel={t('common.delete')} {busy} onconfirm={() => run(async () => { await api.delete(base); Navigation.follow(`/atc-media/${sid}`); }, t('media.deleted'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'purge'} title={t('media.purge')} message={t('media.purgeDesc', { name: f?.name ?? '' })} danger typeWord={f?.name} confirmLabel={t('media.purge')} {busy} onconfirm={() => run(async () => { await api.delete(`${base}?permanent=true`); Navigation.follow(`/atc-media/${sid}`); }, t('media.purged'))} oncancel={() => { confirm = null; }} />
<Dialog {failure} help={t('help.dialog.mediaRename')} open={renameOpen} title={t('media.rename')} onclose={() => { renameOpen = false; }}>
  <div class="field"><FieldLabel for="nn" help={t('help.media.name')}>{t('media.newName')}</FieldLabel><input id="nn" class="input" bind:value={newName} /></div>
  {#snippet footer()}<button class="btn" onclick={() => { renameOpen = false; }}>{t('common.cancel')}</button><button class="btn primary" onclick={rename} disabled={busy || !newName.trim()}>{t('common.save')}</button>{/snippet}
</Dialog>
<Dialog {failure} help={t('help.dialog.mediaOwner')} open={ownerOpen} title={t('media.assign')} onclose={() => { ownerOpen = false; }}>
  <div class="stack">
    <div class="field"><FieldLabel for="ow-key" help={t('help.media.ownerKey')}>{t('media.owner')}</FieldLabel><input id="ow-key" class="input mono" bind:value={newOwner} maxlength="64" autocomplete="off" /></div>
    <div class="field"><FieldLabel for="ow-user" help={t('help.media.ownerEndUser')}>{t('media.endUser')}</FieldLabel><input id="ow-user" class="input mono" bind:value={newEndUser} maxlength="128" autocomplete="off" /></div>
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { ownerOpen = false; }} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={chooseOwner} disabled={busy || !ownerValid || !ownerChanged}>{t('common.save')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={assigning !== null} title={t('media.assign')} message={t(assigning?.endUser ? 'media.assignDesc' : 'media.unassignDesc', { name: f?.name ?? '', owner: assigning?.owner ?? f?.owner ?? '', user: assigning?.endUser ?? '' })} irreversible={false} confirmLabel={t('media.assign')} {busy} onconfirm={assign} oncancel={() => { assigning = null; }} />

<style>
  .detail { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  .detail > * { min-width: 0; }
  @media (max-width: 900px) { .detail { grid-template-columns: minmax(0, 1fr); } }
  .preview { display: grid; place-items: center; min-height: 240px; background: var(--surface-2); border-radius: var(--radius); }
  .preview-image { max-width: 100%; max-height: 60vh; border-radius: 6px; }
  .checksum { overflow-wrap: anywhere; }
  .ttl { width: 110px; }
  .col-ttl { width: 90px; }
  .link { max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .col-copy { width: 40px; }
</style>
