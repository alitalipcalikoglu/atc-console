<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import RankedList from '#lib/components/RankedList.svelte';
  import Bars from '#lib/components/Bars.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import LinkForm from './LinkForm.svelte';
  import ExportForm from './ExportForm.svelte';
  import { LinkTargets } from '#lib/client/link-targets.js';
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
  const DAYS = 30;
  const base = $derived(`/services/${sid}/atc-shortlink/links/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(`${base}?days=${DAYS}`));
  $effect(() => { res.load(); });
  const d = $derived(/** @type {any} */ (res.data));
  const l = $derived(d?.link);
  const st = $derived(d?.stats);
  let busy = $state(false);
  let editOpen = $state(false);
  let exportOpen = $state(false);
  /** @type {'disable'|'delete'|null} */ let confirm = $state(null);
  /** @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(fn, ok, reload = true) {
    busy = true;
    try { await fn(); toasts.ok(ok); confirm = null; editOpen = false; if (reload) await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @param {Record<string, unknown>} body */
  function save(body) {
    if (!Object.keys(body).length) { toasts.info(t('common.noChanges')); editOpen = false; return; }
    run(() => api.patch(base, body), t('sl.updated'));
  }
  /** Non-bot clicks per serving target; key null is the link's own URL. */
  const split = $derived(new Map(/** @type {{ targetIndex: number|null, clicks: number }[]} */ (st?.byTarget ?? []).map((x) => [x.targetIndex, x.clicks])));
  const splitTotal = $derived([...split.values()].reduce((a, n) => a + n, 0));
  const qrSrc = $derived(`/api${base}/qr.png?scale=6&margin=2`);
</script>

<Page help={t('help.page.shortlinkLink')} docs={sid} title={l ? l.code : t('sl.link')} back="/atc-shortlink/{sid}">
  {#snippet actions()}
    {#if l && session.isAdmin}
      <button class="btn" onclick={() => { exportOpen = true; }} aria-label={t('sl.export')} title={t('sl.export')}><Icon name="download" size={16} /><span class="hide-m"> {t('sl.export')}</span></button>
      <button class="btn" onclick={() => { editOpen = true; }} disabled={busy}><Icon name="settings" size={16} /><span class="hide-m"> {t('sl.edit')}</span></button>
      {#if l.enabled}<button class="btn danger" onclick={() => { confirm = 'disable'; }} disabled={busy}><Icon name="lock" size={16} /><span class="hide-m"> {t('sl.disable')}</span></button>
      {:else}<button class="btn primary" onclick={() => run(() => api.patch(base, { enabled: true }), t('sl.updated'))} disabled={busy}><Icon name="unlock" size={16} /><span class="hide-m"> {t('sl.enable')}</span></button>{/if}
      <button class="btn danger" onclick={() => { confirm = 'delete'; }} disabled={busy} aria-label={t('common.delete')}><Icon name="trash" size={16} /><span class="menu-only">{t('common.delete')}</span></button>
    {/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !l}<Skeleton rows={10} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body detail">
        <div class="info">
          <div class="row wrap toolbar">
            <StatusBadge status={l.status} label={t(`sl.${l.status}`)} />
            <span class="badge plain">{l.permanent ? '301' : '302'}</span>
            {#each l.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}
          </div>
          <div class="row shrink toolbar"><a class="mono truncate short-url" href={l.shortUrl} target="_blank" rel="noreferrer">{l.shortUrl}</a><CopyButton text={l.shortUrl} /></div>
          <dl class="kv">
            <dt>{t('sl.url')}</dt><dd class="row"><a class="truncate" href={l.url} target="_blank" rel="noreferrer" title={l.url}>{l.url}</a><CopyButton text={l.url} /></dd>
            {#if l.domain}<dt>{t('sl.domain')}</dt><dd class="mono small">{l.domain}</dd>{/if}
            <dt>{t('sl.clicks')}</dt><dd><strong>{fmt.int(l.clicks)}</strong>{#if l.maxClicks != null} / {fmt.int(l.maxClicks)} <span class="faint small">({t('sl.remaining', { n: fmt.int(l.remainingClicks) })})</span>{/if}</dd>
            <dt>{t('sl.lastClick')}</dt><dd>{#if l.lastClickAt}<Time value={l.lastClickAt} />{:else}<span class="faint">{t('sl.never')}</span>{/if}</dd>
            <dt>{t('sl.expiresAt')}</dt><dd>{#if l.expiresAt}<Time value={l.expiresAt} mode="absolute" /> <span class="faint small">(<Time value={l.expiresAt} />)</span>{:else}<span class="faint">{t('sl.never')}</span>{/if}</dd>
            <dt>{t('sl.utm')}</dt><dd>{t(`sl.utm.${l.utm ?? 'passthrough'}`)}{#if l.utm === 'fixed' && l.utmParams}<div class="row wrap tighter follows closer">{#each Object.entries(l.utmParams) as [k, v] (k)}<span class="badge plain mono" title={k}>{k.replace('utm_', '')}={v}</span>{/each}</div>{/if}</dd>
            <dt>{t('sl.access')}</dt><dd class="row wrap tight">
              <StatusBadge status={l.passwordProtected ? 'ok' : 'plain'} label={l.passwordProtected ? t('sl.passwordSet') : t('sl.passwordNone')} />
              {#if l.interstitial}<span class="badge info">{t('sl.interstitial')}</span>{/if}
              {#if l.webhookUrl}<span class="badge plain mono small truncate fits" title={l.webhookUrl}>{t('sl.webhook')}: {l.webhookUrl.replace(/^https:\/\//, '')}</span>{/if}
            </dd>
            {#if l.note}<dt>{t('sl.note')}</dt><dd>{l.note}</dd>{/if}
            <dt>{t('sl.createdBy')}</dt><dd><span class="mono small">{l.createdBy}</span> · <Time value={l.createdAt} mode="absolute" /></dd>
            <dt>{t('sl.preview')}</dt><dd><a class="mono small" href={l.previewUrl} target="_blank" rel="noreferrer">{l.previewUrl} <Icon name="external" size={12} /></a></dd>
          </dl>
        </div>
        <div class="qr">
          <img src={qrSrc} alt="QR {l.shortUrl}" width="180" height="180" />
          <a class="btn sm" href={qrSrc} download="{l.code}.png"><Icon name="download" size={14} /> {t('sl.download')}</a>
          <p class="xs faint qr-note">{t('sl.qrHint')}</p>
        </div>
      </div></div>

      <div class="grid tile-grid wide">
        <Stat label={t('sl.clicksWindow', { d: DAYS })} value={fmt.int(st?.clicks)} />
        <Stat label={t('sl.visitors')} value={fmt.int(st?.visitors)} />
        <Stat label={t('sl.bots')} value={fmt.int(st?.bots)} />
        <Stat label={t('sl.byDevice')} value={st?.byDevice?.mobile != null || st?.byDevice?.desktop != null ? `${fmt.int(st.byDevice.mobile ?? 0)} / ${fmt.int(st.byDevice.desktop ?? 0)}` : '–'} sub="mobile / desktop" />
      </div>

      {#if l.targets?.length}
        <Panel title={t('sl.targets')} flush>
          {#snippet aside()}<span class="xs faint">{t('sl.clicksWindow', { d: DAYS })}</span>{/snippet}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('sl.targetUrl')}</th><th>{t('sl.targetMatch')}</th><th class="num">{t('sl.targetWeight')}</th><th class="num">{t('sl.clicks')}</th><th class="num hide-m">{t('sl.share')}</th></tr></thead>
            <tbody>
              {#each [{ url: l.url, match: null, weight: null, index: null }, ...l.targets.map((/** @type {any} */ x, /** @type {number} */ i) => ({ ...x, index: i }))] as r (r.index ?? -1)}
                {const n = $derived(split.get(r.index) ?? 0)}
                <tr>
                  <td class="truncate small cap-xl" title={r.url}>{r.url.replace(/^https?:\/\//, '')}</td>
                  <td class="small">{r.index === null ? t('sl.targetDefault') : LinkTargets.describe(r) || t('sl.targetEveryone')}</td>
                  <td class="num">{r.weight ?? '–'}</td>
                  <td class="num">{fmt.int(n)}</td>
                  <td class="num hide-m">{splitTotal ? `${Math.round((n / splitTotal) * 100)}%` : '–'}</td>
                </tr>
              {/each}
            </tbody>
          </table></div>
        </Panel>
      {/if}

      {#if st && st.clicks > 0}
        <Panel title={t('sl.byDay')}>
          {#snippet aside()}<span class="xs faint">{t('sl.clicksWindow', { d: DAYS })}</span>{/snippet}
          <Bars items={st.byDay.map((/** @type {any} */ d) => ({ value: d.clicks, title: `${d.day}: ${d.clicks} (${d.visitors})` }))} height={90} label={t('sl.byDay')} />
          <div class="row xs faint axis"><span>{st.byDay[0]?.day}</span><span>{st.byDay.at(-1)?.day}</span></div>
        </Panel>
        <div class="grid field-grid panel spaced">
          <Panel title={t('sl.byReferrer')}>
            <RankedList items={st.byReferrer.map((/** @type {any} */ r) => ({ id: r.referrer ?? '', label: r.referrer ?? t('sl.direct'), mono: Boolean(r.referrer), value: fmt.int(r.clicks) }))} />
          </Panel>
          {#if st.byCountry?.length}
            <Panel title={t('sl.byCountry')}>
              <RankedList items={st.byCountry.slice(0, 10).map((/** @type {any} */ c) => ({ id: c.country ?? '', label: c.country ?? t('sl.unknown'), mono: Boolean(c.country), value: fmt.int(c.clicks) }))} />
            </Panel>
          {/if}
          <Panel title={t('sl.recent')} flush>
            <div class="table-wrap"><table class="table">
              <thead><tr><th>{t('common.at')}</th><th>{t('sl.device')}</th><th>{t('sl.referrer')}</th><th class="hide-m">{t('sl.visitor')}</th></tr></thead>
              <tbody>{#each st.recent as c, i (i)}<tr><td class="nowrap"><Time value={c.at} /></td><td><span class="badge plain">{c.device}</span></td><td class="small truncate cap-xxs">{c.referrer ?? '–'}</td><td class="mono xs faint hide-m">{c.visitor.slice(0, 12)}</td></tr>{/each}</tbody>
            </table></div>
          </Panel>
        </div>
      {:else if st}
        <Empty icon="activity" title={t('sl.noClicks')} />
      {/if}
    </div>
  {/if}
</Page>

<LinkForm {failure} {sid} open={editOpen} title={t('sl.edit')} submitLabel={t('common.save')} initial={l} {busy} onsubmit={save} onclose={() => { editOpen = false; }} />
<ExportForm open={exportOpen} {sid} code={l?.code ?? ''} onclose={() => { exportOpen = false; }} />
<Confirm {failure} open={confirm === 'disable'} title={t('sl.disable')} message={t('sl.disableDesc')} confirmLabel={t('sl.disable')} {busy} onconfirm={() => run(() => api.patch(base, { enabled: false }), t('sl.updated'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('sl.delete')} message={t('sl.deleteDesc')} danger typeWord={l?.code} confirmLabel={t('common.delete')} {busy} onconfirm={() => run(async () => { await api.delete(base); Navigation.follow(`/atc-shortlink/${sid}`); }, t('sl.deleted'), false)} oncancel={() => { confirm = null; }} />

<style>
  .detail { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 20px; align-items: start; }
  .info { min-width: 0; }
  .qr { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 180px; }
  .qr img { border-radius: 8px; background: #fff; display: block; }
  @media (max-width: 700px) { .detail { grid-template-columns: minmax(0, 1fr); } .qr { width: 100%; } }
  .short-url { font-size: 1.05rem; font-weight: 600; }
  .qr-note { text-align: center; }
  .axis { justify-content: space-between; margin-top: 4px; }
</style>
