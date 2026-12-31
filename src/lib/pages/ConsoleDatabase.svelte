<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** The console's own SQLite file: size, write-ahead log, free pages and the last checkpoint, with the checkpoint action for an account that is not limited to some services. */
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Time from '#lib/components/Time.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const res = new Resource(() => api.get('/health'));
  $effect(() => { res.load(); });
  const db = $derived(/** @type {any} */ (res.data)?.database);
  let confirm = $state(false);
  let busy = $state(false);
  async function checkpoint() {
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post('/maintenance/checkpoint', {}));
      if (r.busy) toasts.warn(t('about.dbBusy')); else toasts.ok(t('about.dbCheckpointed', { n: fmt.int(r.checkpointedFrames) }));
      confirm = false; await res.load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** Re-load on demand; the page's refresh button calls it. */
  export function reload() { return res.load(); }
</script>

<Panel title={t('about.db')}>
  {#snippet aside()}
    {#if session.canManageAdmins}<button class="btn sm" onclick={() => { confirm = true; }} disabled={busy || !db} aria-label={t('about.dbCheckpoint')} title={t('about.dbCheckpoint')}><Icon name="database" size={14} /><span class="hide-m"> {t('about.dbCheckpoint')}</span></button>{/if}
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} />
  {:else if !db}<Skeleton rows={3} />
  {:else}
    <dl class="kv">
      <dt>{t('about.dbFile')}</dt><dd class="mono small">{db.file}</dd>
      <dt>{t('about.dbSize')}</dt><dd>{fmt.bytes(db.bytes)} <span class="small muted">· {t('about.dbPages', { n: fmt.int(db.pageCount), free: fmt.int(db.freePages) })}</span></dd>
      <dt>{t('about.dbWal')}</dt><dd>{fmt.bytes(db.walBytes)}</dd>
      <dt>{t('about.dbLast')}</dt>
      <dd>{#if db.lastCheckpoint}<span class="row wrap tight"><Time value={db.lastCheckpoint.at} />{#if db.lastCheckpoint.busy}<StatusBadge status="warning" label={t('about.dbPartial')} />{/if}<span class="small muted">{t('about.dbBy', { who: db.lastCheckpoint.by ?? '–' })}</span></span>{:else}<span class="muted">{t('about.dbNever')}</span>{/if}</dd>
    </dl>
    <p class="small muted note">{t('about.dbBackup')}</p>
  {/if}
</Panel>
<Confirm {failure} open={confirm} title={t('about.dbCheckpoint')} message={t('about.dbCheckpointDesc')} confirmLabel={t('about.dbCheckpoint')} {busy} onconfirm={checkpoint} oncancel={() => { confirm = false; }} />

<style>
  .note { margin: 12px 0 0; }
</style>
