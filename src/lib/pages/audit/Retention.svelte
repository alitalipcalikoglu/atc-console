<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** Audit retention: what is kept and why (stats), legal holds, and the chain's self-check with its signed anchors. */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import RankedList from '#lib/components/RankedList.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import HoldForm from './HoldForm.svelte';
  import { api } from '#lib/client/api.js';
  import { AuditExport } from '#lib/client/audit-export.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-audit`);
  const stats = new Resource(() => api.get(`${base}/stats?hours=24`));
  const status = new Resource(() => api.get(`/services/${sid}/status`));
  const head = new Resource(() => api.get(`${base}/chain/head`));
  const st = $derived(/** @type {any} */ (stats.data));
  const ret = $derived(st?.retention);
  /** The last scheduled self-check (`/ready` carries it once one has run). */
  const check = $derived(/** @type {any} */ (status.data)?.readyDetail?.chain ?? null);
  const hd = $derived(/** @type {any} */ (head.data));

  // ---- legal holds
  const holds = new Paged(() => `${base}/holds?limit=50`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  let formOpen = $state(false);
  /** @type {any|null} */ let releasing = $state(null);
  let busy = $state(false);
  /** @param {{ source?: string, from: string, to: string, reason: string }} body */
  async function createHold(body) {
    busy = true;
    try { await api.post(`${base}/holds`, body); toasts.ok(t('ev.holdCreated')); formOpen = false; await Promise.all([holds.load(), stats.load()]); }
    catch (e) { failure.show(e); } finally { busy = false; }
  }
  async function release() {
    if (!releasing) return;
    busy = true;
    try { await api.delete(`${base}/holds/${encodeURIComponent(releasing.id)}`); toasts.ok(t('ev.holdReleased')); releasing = null; await Promise.all([holds.load(), stats.load()]); }
    catch (e) { failure.show(e); } finally { busy = false; }
  }

  // ---- signed anchors
  const anchors = new Paged(() => `${base}/chain/anchors?limit=20`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  /** The anchor as the service signed it: the file verifies with the public key at /.well-known/audit-anchor-key. @param {any} a */
  const downloadAnchor = (a) => AuditExport.save(new Blob([`${JSON.stringify({ service: sid, ...a }, null, 2)}\n`], { type: 'application/json' }), `anchor-${String(a.seq).padStart(16, '0')}.json`);

  const reload = () => Promise.all([stats.load(), status.load(), head.load(), holds.load(), anchors.load()]);
  $effect(() => { sid; reload(); });
  const sources = $derived(/** @type {string[]} */ (st?.bySource?.map((/** @type {any} */ s) => s.source) ?? []));
</script>

<Page help={t('help.page.auditRetention')} docs={sid} title={t('ev.retention')} desc={t('ev.retentionDesc')} back="/atc-audit/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => { formOpen = true; }} aria-label={t('ev.holdCreate')} title={t('ev.holdCreate')}><Icon name="plus" size={16} /><span class="hide-m"> {t('ev.holdCreate')}</span></button>{/if}
    <RefreshButton onclick={reload} />
  {/snippet}
  <div class="stack">
    <div class="grid stat-row">
      <Stat label={t('ev.retDays')} value={ret ? fmt.int(ret.days) : undefined} sub={t('ev.retDaysSub')} />
      <Stat label={t('ev.retHolds')} value={ret ? fmt.int(ret.holds) : undefined} />
      <Stat label={t('ev.retHeld')} value={ret ? fmt.int(ret.held) : undefined} tone={ret?.held ? 'warn' : ''} />
      <Stat label={t('ev.retLonger')} value={ret ? fmt.int(ret.retainedLonger) : undefined} />
      <Stat label={t('ev.retExpiredKept')} value={ret ? fmt.int(ret.expiredKept) : undefined} sub={t('ev.retExpiredKeptSub')} />
    </div>
    {#if ret && Object.keys(ret.bySource).length}
      <Panel title={t('ev.retBySource')}>
        <RankedList items={Object.entries(ret.bySource).map(([source, days]) => ({ id: source, label: source, value: t('ev.retDaysValue', { n: fmt.int(/** @type {number} */ (days)) }) }))} />
      </Panel>
    {/if}

    <Panel title={t('ev.holds')} flush>
      <p class="small muted note">{t('ev.holdsDesc')}</p>
      {#if holds.error}<ErrorBox error={holds.error} onretry={() => holds.load()} />
      {:else if !holds.loaded}<Skeleton rows={3} />
      {:else if !holds.items.length}<Empty icon="lock" title={t('ev.holdsEmpty')} desc={t('ev.holdsEmptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('ev.source')}</th><th>{t('ev.holdRange')}</th><th class="hide-m">{t('ev.holdReason')}</th><th class="hide-m">{t('common.created')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
          <tbody>{#each holds.items as h (h.id)}
            <tr>
              <td>{#if h.source}<code>{h.source}</code>{:else}<span class="muted">{t('ev.holdAllSources')}</span>{/if}<div class="xs faint mono hide-m">{h.id}</div></td>
              <td class="small"><Time value={h.from} mode="absolute" /><div class="xs faint">→ <Time value={h.to} mode="absolute" /></div></td>
              <td class="hide-m small"><span class="truncate reason" title={h.reason}>{h.reason}</span></td>
              <td class="hide-m small nowrap"><Time value={h.createdAt} /><div class="xs faint mono">{h.createdBy}</div></td>
              {#if session.isAdmin}<td class="right"><RowMenu label={t('common.actions')} items={[{ label: t('ev.holdRelease'), icon: 'unlock', danger: true, disabled: busy, run: () => { releasing = h; } }]} /></td>{/if}
            </tr>
          {/each}</tbody>
        </table></div>
        <LoadMore list={holds} />
      {/if}
    </Panel>

    <Panel title={t('ev.chain')}>
      {#snippet aside()}{#if check}<StatusBadge status={check.ok ? 'ok' : 'failed'} label={check.ok ? t('ev.checkOk') : t('ev.checkFailed')} />{/if}{/snippet}
      {#if status.error}<ErrorBox error={status.error} onretry={() => status.load()} />
      {:else}
        <dl class="kv">
          <dt>{t('ev.checkLast')}</dt><dd>{#if check}<Time value={check.at} mode="absolute" />{:else}<span class="muted">{t('ev.checkNone')}</span>{/if}</dd>
          {#if check}<dt>{check.ok ? t('ev.checkHead') : t('ev.checkBroken')}</dt><dd class="mono">{check.seq ?? '–'}</dd>{/if}
          {#if hd}<dt>{t('ev.headSeq')}</dt><dd class="mono">{hd.seq}</dd>{/if}
        </dl>
        {#if check && !check.ok}<p class="small danger-text note0">{t('ev.checkFailedDesc')}</p>{/if}
      {/if}
    </Panel>

    <Panel title={t('ev.anchors')} flush>
      {#if anchors.error}<ErrorBox error={anchors.error} onretry={() => anchors.load()} />
      {:else if !anchors.loaded}<Skeleton rows={3} />
      {:else if !anchors.items.length}<Empty icon="shield" title={t('ev.anchorsEmpty')} desc={t('ev.anchorsEmptyDesc')} />
      {:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>#</th><th class="hide-m">{t('ev.anchorHash')}</th><th>{t('common.at')}</th><th class="hide-m">{t('ev.anchorKey')}</th><th></th></tr></thead>
          <tbody>{#each anchors.items as a (a.seq)}
            <tr>
              <td class="mono small">{a.seq}</td>
              <td class="hide-m"><span class="row tighter"><span class="mono xs truncate hash" title={a.hash}>{a.hash}</span><CopyButton text={a.hash} /></span></td>
              <td class="small nowrap"><Time value={a.at} /></td>
              <td class="hide-m small mono">{a.keyId}</td>
              <td class="right"><button class="btn sm" onclick={() => downloadAnchor(a)} aria-label={t('ev.anchorDownload')} title={t('ev.anchorDownload')}><Icon name="download" size={14} /><span class="hide-m"> {t('ev.anchorDownload')}</span></button></td>
            </tr>
          {/each}</tbody>
        </table></div>
        <LoadMore list={anchors} />
      {/if}
    </Panel>
  </div>
</Page>

<HoldForm {failure} open={formOpen} {sources} {busy} onsubmit={createHold} onclose={() => { formOpen = false; }} />
<Confirm {failure} open={releasing !== null} title={t('ev.holdRelease')} message={t('ev.holdReleaseDesc')} danger typeWord={releasing?.id} confirmLabel={t('ev.holdRelease')} {busy} onconfirm={release} oncancel={() => { releasing = null; }} />

<style>
  .stat-row { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .note { margin: 0; padding: 10px 16px 0; }
  .note0 { margin: 10px 0 0; }
  .reason { display: block; max-width: 280px; }
  .hash { max-width: 220px; display: block; }
</style>
