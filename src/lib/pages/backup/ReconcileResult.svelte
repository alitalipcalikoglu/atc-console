<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** The answer of "Reconcile": what was compared, what was queued again and which media files no backup names. Orphans are deleted only when picked and confirmed. */
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import { api } from '#lib/client/api.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  const session = useSession();
  /** @type {{ sid: string, result: any|null, onclose: () => void, onreconciled: (result: any) => void }} */
  let { sid, result, onclose, onreconciled } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  /** @type {string[]} */ let picked = $state([]);
  // Only ids the current answer still names count: those of an earlier one may be gone.
  const chosen = $derived(picked.filter((id) => result?.orphanFiles.some((/** @type {any} */ f) => f.id === id)));
  let asking = $state(false);
  let busy = $state(false);
  /** @param {string} id @param {boolean} on */
  const pick = (id, on) => { picked = on ? [...picked, id] : picked.filter((p) => p !== id); };
  async function remove() {
    busy = true;
    try { onreconciled(await api.post(`/services/${sid}/atc-backup/reconcile`, { deleteOrphans: chosen })); }
    catch (e) { failure.show(e); } finally { busy = false; asking = false; }
  }
</script>

<Dialog {failure} help={t('help.dialog.bkReconcile')} open={result !== null} title={t('bk.reconcileResult')} {onclose}>
  {#if result}
    <div class="grid stats">
      <Stat label={t('bk.recChecked')} value={fmt.int(result.checked)} />
      <Stat label={t('bk.recMedia')} value={fmt.int(result.mediaFiles)} />
      <Stat label={t('bk.recStored')} value={fmt.int(result.stored)} />
      <Stat label={t('bk.recRequeued')} value={fmt.int(result.requeued)} tone={result.requeued ? 'warn' : ''} />
      <Stat label={t('bk.recOrphans')} value={fmt.int(result.orphans)} tone={result.orphans ? 'warn' : ''} />
    </div>
    {#if result.orphansDeleted?.length}<Notice>{t('bk.recDeleted', { n: result.orphansDeleted.length })}</Notice>{/if}
    {#if result.orphansKept?.length}
      <h3 class="subhead">{t('bk.recKept')}</h3>
      <ul class="plain small">{#each result.orphansKept as k (k.id)}<li><span class="mono">{k.id}</span> <span class="faint">· {k.reason}</span></li>{/each}</ul>
    {/if}
    {#if result.requeuedIds.length}
      <h3 class="subhead">{t('bk.recRequeuedIds')}</h3>
      <ul class="plain mono small">{#each result.requeuedIds as id (id)}<li><a href="/atc-backup/{encodeURIComponent(sid)}/backups/{id}">{id}</a></li>{/each}</ul>
      {#if result.requeued > result.requeuedIds.length}<p class="xs faint">{t('bk.recCut', { n: result.requeuedIds.length })}</p>{/if}
    {/if}
    {#if result.orphanFiles.length}
      <h3 class="subhead">{t('bk.recOrphanFiles')}</h3>
      <ul class="plain small">
        {#each result.orphanFiles as f (f.id)}
          <li>
            {#if session.isAdmin}
              <CheckField id="or-{f.id}" bind:checked={() => picked.includes(f.id), (on) => pick(f.id, on)} help={t('help.backup.orphan')}><span class="mono">{f.name}</span> <span class="faint">· {fmt.bytes(f.size)} · {f.id}</span></CheckField>
            {:else}<span class="mono">{f.name}</span> <span class="faint">· {fmt.bytes(f.size)} · {f.id}</span>{/if}
          </li>
        {/each}
      </ul>
      {#if result.orphans > result.orphanFiles.length}<p class="xs faint">{t('bk.recCut', { n: result.orphanFiles.length })}</p>{/if}
    {/if}
    <p class="small muted">{t('bk.recNote')}</p>
  {/if}
  {#snippet footer()}
    {#if session.isAdmin && result?.orphanFiles.length}<button class="btn danger" onclick={() => { asking = true; }} disabled={busy || !chosen.length}>{t('bk.recDelete', { n: chosen.length })}</button>{/if}
    <button class="btn primary" onclick={onclose} disabled={busy}>{t('common.close')}</button>
  {/snippet}
</Dialog>
<Confirm {failure} open={asking} title={t('bk.recDeleteTitle')} message={t('bk.recDeleteConfirm', { n: chosen.length, word: sid })} danger typeWord={sid} confirmLabel={t('bk.recDelete', { n: chosen.length })} {busy} onconfirm={remove} oncancel={() => { asking = false; }} />

<style>
  .stats { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); margin-bottom: 14px; }
  .plain { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 4px; }
  .plain li { min-width: 0; overflow-wrap: anywhere; }
</style>
