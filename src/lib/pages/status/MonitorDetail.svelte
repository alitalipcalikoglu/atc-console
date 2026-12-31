<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** One monitor: state, uptime, settings, check history and incidents; check now, edit, pause, delete. */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import AuditLink from '#lib/components/AuditLink.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Time from '#lib/components/Time.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import MonitorForm from './MonitorForm.svelte';
  import PingToken from './PingToken.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  const svcBase = $derived(`/services/${sid}/atc-status`);
  const base = $derived(`${svcBase}/monitors/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  const d = $derived(/** @type {any} */ (res.data));
  const m = $derived(d?.monitor);
  /** @param {number|null|undefined} v */
  const pct = (v) => (v === null || v === undefined ? '–' : `${v.toFixed(v === 100 ? 0 : 2)}%`);

  const checks = new Paged(() => `${base}/checks?limit=50`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const incidents = new Paged(() => `${svcBase}/incidents?monitor=${encodeURIComponent(id)}&limit=20`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const reloadAll = () => Promise.all([res.load(), checks.load(), incidents.load()]);
  $effect(() => { reloadAll(); });

  let busy = $state(false);
  // Public incident update: shown on the status page and mailed to subscribers; "resolved" closes the incident.
  /** @type {string|null} */ let updating = $state(null);
  /** @type {'investigating'|'identified'|'monitoring'|'resolved'} */ let updStatus = $state('investigating');
  let updMessage = $state('');
  let confirmUpdate = $state(false);
  async function postUpdate() {
    busy = true;
    try { await api.post(`${svcBase}/incidents/${updating}/updates`, { status: updStatus, message: updMessage.trim() }); toasts.ok(t('stx.updPosted')); updating = null; await incidents.load(); } catch (e) { failure.show(e); } finally { busy = false; confirmUpdate = false; }
  }
  // Post-mortem: plain public text, shown on the status page and in the feed once the incident is resolved, so saving asks first.
  /** @type {any|null} */ let writing = $state(null);
  let postmortem = $state('');
  let confirmPostmortem = $state(false);
  /** @param {any} i */
  function openPostmortem(i) { writing = i; postmortem = i.postmortem ?? ''; }
  async function savePostmortem() {
    if (!writing) return;
    busy = true;
    try {
      await api.patch(`${svcBase}/incidents/${encodeURIComponent(writing.id)}`, { postmortem: postmortem.trim() ? postmortem : null });
      toasts.ok(t(postmortem.trim() ? 'stx.pmSaved' : 'stx.pmCleared')); confirmPostmortem = false; writing = null; await incidents.load();
    } catch (e) { failure.show(e); confirmPostmortem = false; } finally { busy = false; }
  }
  let editOpen = $state(false);
  let confirmDelete = $state(false);
  let confirmPause = $state(false);
  let confirmRotate = $state(false);
  /** @type {string|null} */ let pingPath = $state(null);
  async function rotate() {
    busy = true;
    try { const r = /** @type {any} */ (await api.put(base, { rotateToken: true })); pingPath = r.pingPath ?? null; confirmRotate = false; toasts.ok(t('stx.rotated')); await res.load(); }
    catch (e) { failure.show(e); } finally { busy = false; }
  }
  async function checkNow() {
    busy = true;
    try { const r = /** @type {any} */ (await api.post(`${base}/check`, {})); if (r.check.ok) toasts.ok(t('stx.checkOk', { ms: fmt.int(r.check.latencyMs) })); else toasts.error(new Error(t('stx.checkFailed', { error: r.check.error }))); await reloadAll(); }
    catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @param {string} _id @param {Record<string, unknown>} body */
  async function save(_id, body) {
    if (!Object.keys(body).length) { toasts.info(t('common.noChanges')); editOpen = false; return; }
    busy = true;
    try { await api.put(base, body); toasts.ok(t('stx.updated')); editOpen = false; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @param {boolean} paused */
  async function setPaused(paused) {
    busy = true;
    try { await api.put(base, { paused }); toasts.ok(t(paused ? 'stx.pausedOk' : 'stx.resumedOk')); confirmPause = false; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  async function remove() {
    busy = true;
    try { await api.delete(base); toasts.ok(t('stx.deleted')); Navigation.follow(`/atc-status/${sid}`); } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.statusMonitor')} docs={sid} title={m ? m.name : t('stx.monitor')} back="/atc-status/{sid}">
  {#snippet actions()}
    <AuditLink targetId={id} />
    {#if m && session.isAdmin}
      <button class="btn primary" onclick={checkNow} disabled={busy} aria-label={t('stx.checkNow')} title={t('stx.checkNow')}><Icon name="play" size={16} /><span class="hide-m"> {t('stx.checkNow')}</span></button>
      <RowMenu label={t('common.actions')} items={[
        { label: t('stx.edit'), icon: 'settings', run: () => { editOpen = true; } },
        m.paused ? { label: t('stx.resume'), icon: 'play', run: () => setPaused(false) } : { label: t('stx.pause'), icon: 'pause', run: () => { confirmPause = true; } },
        ...(m.kind === 'heartbeat' ? [{ label: t('stx.rotate'), icon: 'refresh', run: () => { confirmRotate = true; } }] : []),
        ...(m.deletable ? [{ label: t('common.delete'), icon: 'trash', danger: true, run: () => { confirmDelete = true; } }] : []),
      ]} />
    {/if}
    <RefreshButton onclick={reloadAll} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !m}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="grid stat-row">
        <Stat label={t('stx.state')} value={t(`stx.s.${m.state}`)} tone={m.state === 'down' ? 'danger' : m.state === 'degraded' ? 'warn' : ''} sub={d.openIncident ? `${t('stx.downSince')} ${fmt.relative(d.openIncident.openedAt)}` : m.lastCheck ? `${m.lastCheck.status ?? '–'} · ${m.lastCheck.ok ? `${fmt.int(m.lastCheck.latencyMs)} ms` : t('stx.failedShort')}` : undefined} />
        <Stat label={t('stx.uptime24h')} value={pct(d.uptime['24h'].uptime)} sub={[d.uptime['24h'].avgMs === null ? null : t('stx.avg', { ms: fmt.int(d.uptime['24h'].avgMs) }), t('stx.uptimeNote')].filter(Boolean).join(' · ')} />
        <Stat label={t('stx.uptime7d')} value={pct(d.uptime['7d'].uptime)} sub={t('stx.uptimeNote')} />
        <Stat label={t('stx.uptime30d')} value={pct(d.uptime['30d'].uptime)} sub={d.uptime['30d'].basis === 'incidents' ? `${t('stx.uptimeNote')} · ${t('stx.basisIncidents')}` : t('stx.uptimeNote')} />
      </div>
      {#if m.warning}<Notice tone="warn" icon="alert">{m.warning}{#if m.certExpiresAt}&nbsp;· {t('stx.certExpires')} <Time value={m.certExpiresAt} mode="absolute" />{/if}</Notice>{/if}
      <Panel title={t('stx.settings')}>
        {#snippet aside()}<span class="row wrap tight">{#if m.public}<StatusBadge status="public" label={t('stx.public')} />{/if}{#if m.origin === 'env'}<StatusBadge status="default" label={t('stx.seeded')} />{/if}</span>{/snippet}
        {#if m.description}<p class="no-margin desc-line">{m.description}</p>{/if}
        <dl class="kv">
          <dt>{t('stx.kind')}</dt><dd>{t(`stx.k.${m.kind}`)}</dd>
          {#if m.kind !== 'heartbeat'}<dt>{m.kind === 'http' ? t('stx.url') : m.kind === 'dns' ? t('stx.dnsHost') : t('stx.targetHost')}</dt><dd class="mono small truncate" title={m.url}>{m.kind === 'http' ? `${m.method} ` : ''}{m.url}</dd>{/if}
          <dt>{t('stx.every')}</dt><dd>{fmt.duration(m.intervalSec)}</dd>
          {#if m.kind === 'heartbeat'}
            <dt>{t('stx.graceLabel')}</dt><dd>{fmt.duration(m.graceSec)}</dd>
            <dt>{t('stx.lastPing')}</dt><dd>{#if m.lastPingAt}<Time value={m.lastPingAt} />{:else}{t('stx.neverPinged')}{/if}</dd>
          {:else}
            <dt>{t('stx.timeoutLabel')}</dt><dd>{fmt.ms(m.timeoutMs)}</dd>
          {/if}
          {#if m.kind === 'http'}<dt>{t('stx.expect')}</dt><dd class="mono small">{m.expectStatus.join(', ')}</dd>{/if}
          {#if m.expectText}<dt>{t('stx.expectText')}</dt><dd class="mono small">{m.expectText}</dd>{/if}
          {#if m.kind === 'tls'}<dt>{t('stx.warnDays')}</dt><dd>{m.warnDays ?? t('stx.warnDefault')}</dd>{/if}
          {#if m.kind === 'tls' && m.certExpiresAt}<dt>{t('stx.certExpires')}</dt><dd><span class="row wrap tight"><Time value={m.certExpiresAt} mode="absolute" />{#if m.warning}<StatusBadge status="warning" label={t('stx.certWarning')} />{/if}</span></dd>{/if}
          {#if m.kind === 'dns'}<dt>{t('stx.dnsType')}</dt><dd class="mono">{m.dnsType}</dd>{/if}
          <dt>{t('stx.threshold')}</dt><dd>{m.failThreshold}</dd>
          <dt>{t('stx.routeTitle')}</dt><dd class="small">{#if m.alerts}{m.alerts.emails.length ? m.alerts.emails.join(', ') : t('stx.routeGlobalEmails')} · {t(`stx.routeSev.${m.alerts.severity}`)} · <StatusBadge status={m.alerts.webhookSet ? 'on' : 'off'} label={m.alerts.webhookSet ? t('stx.routeWebhookOn') : t('stx.routeWebhookOff')} />{:else}<span class="muted">{t('stx.routeGlobal')}</span>{/if}</dd>
          <dt>{t('stx.nextCheck')}</dt><dd>{#if m.nextCheckAt}<Time value={m.nextCheckAt} />{:else}–{/if}</dd>
          <dt>{t('stx.createdBy')}</dt><dd class="mono small">{m.createdBy}</dd>
        </dl>
      </Panel>

      <Panel title={t('stx.checks')} flush>
        {#if checks.error}<ErrorBox error={checks.error} onretry={() => checks.load()} />
        {:else if !checks.items.length}<Empty icon="activity" title={t('stx.noChecks')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('stx.time')}</th><th>{t('stx.result')}</th><th>{t('stx.httpStatus')}</th><th>{t('stx.latency')}</th><th class="hide-m">{t('stx.error')}</th></tr></thead>
            <tbody>
              {#each checks.items as c, i (`${c.at}-${i}`)}
                <tr>
                  <td class="small nowrap"><Time value={c.at} /></td>
                  <td><StatusBadge status={c.ok ? 'up' : 'down'} label={c.ok ? t('stx.pass') : t('stx.fail')} /></td>
                  <td class="mono small">{c.status ?? '–'}</td>
                  <td class="small">{fmt.int(c.latencyMs)} ms</td>
                  <td class="hide-m small"><span class="truncate err">{c.error ?? ''}</span></td>
                </tr>
              {/each}
            </tbody>
          </table></div>
          <LoadMore list={checks} />
        {/if}
      </Panel>

      <Panel title={t('stx.incidents')} flush>
        {#if incidents.error}<ErrorBox error={incidents.error} onretry={() => incidents.load()} />
        {:else if !incidents.items.length}<Empty icon="check" title={t('stx.noIncidents')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('stx.opened')}</th><th>{t('stx.state')}</th><th>{t('stx.duration')}</th><th class="hide-m">{t('stx.cause')}</th><th class="hide-m">{t('stx.pm')}</th><th></th></tr></thead>
            <tbody>
              {#each incidents.items as i (i.id)}
                <tr>
                  <td class="small nowrap"><Time value={i.openedAt} /></td>
                  <td><StatusBadge status={i.state} label={t(`stx.i.${i.state}`)} />{#if i.notifyError}<div class="xs danger-text truncate err" title={i.notifyError}>{i.notifyError}</div>{/if}</td>
                  <td class="small">{fmt.duration(i.durationSec)}</td>
                  <td class="hide-m small"><span class="truncate err" title={i.cause}>{i.cause}</span></td>
                  <td class="hide-m">{#if i.postmortem}<StatusBadge status={i.state === 'closed' ? 'published' : 'draft'} label={i.state === 'closed' ? t('stx.pmPublished') : t('stx.pmWaiting')} />{:else}<span class="faint">–</span>{/if}</td>
                  <td class="actions">{#if session.isAdmin}<RowMenu label={t('common.actions')} items={[
                    ...(i.state === 'open' ? [{ label: t('stx.updPost'), icon: 'plus', run: () => { updating = i.id; updStatus = 'investigating'; updMessage = ''; } }] : []),
                    { label: i.postmortem ? t('stx.pmEdit') : t('stx.pmWrite'), icon: 'file', run: () => openPostmortem(i) },
                  ]} />{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table></div>
          <LoadMore list={incidents} />
        {/if}
      </Panel>
    </div>
  {/if}
</Page>

<Dialog {failure} help={t('help.dialog.statusIncidentUpdate')} open={updating !== null} title={t('stx.updPost')} onclose={() => { updating = null; }}>
  <div class="stack">
    <div class="field"><FieldLabel for="upd-status" help={t('help.stx.updStatus')}>{t('stx.updStatus')}</FieldLabel><select id="upd-status" class="select" bind:value={updStatus}>{#each ['investigating', 'identified', 'monitoring', 'resolved'] as st (st)}<option value={st}>{t(`stx.upd.${st}`)}</option>{/each}</select></div>
    <div class="field"><FieldLabel for="upd-message" help={t('help.stx.updMessage')}>{t('stx.updMessage')}</FieldLabel><textarea id="upd-message" class="input" rows="4" maxlength="2000" bind:value={updMessage}></textarea></div>
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { updating = null; }} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={() => { confirmUpdate = true; }} disabled={busy || !updMessage.trim()}>{t('stx.updPost')}</button>{/snippet}
</Dialog>
<Dialog {failure} help={t('help.dialog.statusPostmortem')} open={writing !== null} title={t('stx.pm')} onclose={() => { writing = null; }} wide>
  <div class="stack">
    <p class="small muted no-margin">{t('stx.pmDesc')}</p>
    <div class="field"><FieldLabel for="pm-text" help={t('help.stx.pmText')}>{t('stx.pmText')}</FieldLabel><textarea id="pm-text" class="input" rows="12" maxlength="20000" bind:value={postmortem}></textarea><span class="hint">{t('stx.pmCount', { n: fmt.int(postmortem.length), max: fmt.int(20000) })}</span></div>
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { writing = null; }} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={() => { confirmPostmortem = true; }} disabled={busy || postmortem === (writing?.postmortem ?? '')}>{postmortem.trim() ? t('stx.pmPublish') : t('stx.pmClear')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={confirmPostmortem} title={postmortem.trim() ? t('stx.pmPublish') : t('stx.pmClear')} message={postmortem.trim() ? t('stx.pmPublishDesc') : t('stx.pmClearDesc')} confirmLabel={postmortem.trim() ? t('stx.pmPublish') : t('stx.pmClear')} danger={!postmortem.trim()} {busy} onconfirm={savePostmortem} oncancel={() => { confirmPostmortem = false; }} />
<PingToken path={pingPath} onclose={() => { pingPath = null; }} />
<Confirm {failure} open={confirmPause} title={t('stx.pause')} message={t('stx.pauseDesc', { name: m?.name ?? '' })} danger irreversible={false} confirmLabel={t('stx.pause')} {busy} onconfirm={() => setPaused(true)} oncancel={() => { confirmPause = false; }} />
<Confirm {failure} open={confirmUpdate} title={t('stx.updPost')} message={`${t('stx.updConfirmDesc', { name: m?.name ?? '' })}${updStatus === 'resolved' ? ` ${t('stx.updConfirmResolve')}` : ''}`} irreversible confirmLabel={t('stx.updPost')} {busy} onconfirm={postUpdate} oncancel={() => { confirmUpdate = false; }} />
<Confirm {failure} open={confirmRotate} title={t('stx.rotateTitle')} message={t('stx.rotateDesc')} danger confirmLabel={t('stx.rotate')} {busy} onconfirm={rotate} oncancel={() => { confirmRotate = false; }} />
<MonitorForm {failure} open={editOpen} initial={m} {busy} onsubmit={save} onclose={() => { editOpen = false; }} />
<Confirm {failure} open={confirmDelete} title={t('stx.deleteTitle')} message={t('stx.deleteDesc')} danger typeWord={m?.id} confirmLabel={t('common.delete')} {busy} onconfirm={remove} oncancel={() => { confirmDelete = false; }} />

<style>
  .stat-row { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .no-margin { margin: 0; }
  .desc-line { margin-bottom: 10px; }
  .err { display: block; max-width: 280px; }
  .actions { text-align: right; width: 1%; white-space: nowrap; }
</style>
