<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  /** One queue: depth (against its cap), settings, messages by state, dead letters with redrive, dead-lettered messages sent back to their origin, send, purge, delete. */
  import Page from '#lib/components/Page.svelte';
  import AuditLink from '#lib/components/AuditLink.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { QueueSend } from '#lib/client/queue-send.js';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import RowMenu from '#lib/components/RowMenu.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import QueueForm from './QueueForm.svelte';
  import { untrack } from 'svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { page as route } from '$app/state';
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
  const base = $derived(`/services/${sid}/atc-queue/queues/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  const d = $derived(/** @type {any} */ (res.data));
  const q = $derived(d?.queue);
  const STATES = /** @type {const} */ (['ready', 'delayed', 'leased', 'dead']);
  /** @type {'ready'|'delayed'|'leased'|'dead'} */ let state = $state(/** @type {any} */ (STATES.includes(/** @type {any} */ (route.url.searchParams.get('state'))) ? route.url.searchParams.get('state') : 'ready'));
  /** @param {string|null} c */
  const messages = new Paged(() => `${base}/messages?state=${state}&limit=50`, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  $effect(() => { res.load(); });
  $effect(() => { const s = state; untrack(() => { Navigation.replaceQuery(route.url, { state: s }); messages.load(); }); });
  const reloadAll = () => Promise.all([res.load(), messages.load()]);

  /** @type {any} */ let shown = $state(null);
  /** @type {'redrive'|'redriveAll'|'sendBack'|'sendBackAll'|'deleteMessage'|'purge'|'delete'|'pause'|null} */ let confirm = $state(null);
  /** @type {'ready'|'dead'|'all'} */ let purgeWhat = $state('ready');
  /** @type {any} */ let target = $state(null);
  let busy = $state(false);
  /** @param {() => Promise<unknown>} fn */
  async function run(fn) {
    busy = true;
    try { await fn(); confirm = null; target = null; shown = null; await reloadAll(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  const redrive = (/** @type {{ ids?: string[], all?: true, back?: boolean }} */ body) => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/redrive`, body)); toasts.ok(body.back ? t('qu.sentBack', { n: r.redriven, skipped: r.skipped }) : t('qu.redriven', { n: r.redriven })); });
  /** Ready messages that came from another queue (this queue acts as its dead-letter queue) can be sent back. */
  const fromElsewhere = $derived(state === 'ready' && messages.items.some((m) => m.meta?.origin));
  const total = $derived(d ? d.depth.ready + d.depth.delayed + d.depth.leased + d.depth.dead : 0);
  const fill = $derived(q?.maxDepth ? Math.min(100, Math.round((total / q.maxDepth) * 100)) : 0);
  const purge = () => run(async () => { const r = /** @type {any} */ (await api.post(`${base}/purge`, { state: purgeWhat })); toasts.ok(t('qu.purged', { n: r.removed })); });
  const deleteMessage = () => run(async () => { await api.delete(`${base}/messages/${target.id}`); toasts.ok(t('qu.messageDeleted')); });
  async function deleteQueue() {
    busy = true;
    try { await api.delete(`${base}?force=true`); toasts.ok(t('qu.deleted')); Navigation.follow(`/atc-queue/${sid}`); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  let editOpen = $state(false);
  /** Queue names for the dead-letter select, fetched when the editor opens. @type {string[]} */ let queueNames = $state([]);
  async function openEdit() {
    try { const r = /** @type {any} */ (await api.get(`/services/${sid}/atc-queue/queues`)); queueNames = r.items.map((/** @type {any} */ x) => x.name); } catch (e) { failure.show(e); return; }
    editOpen = true;
  }
  /** @param {string} _name @param {Record<string, unknown>} body */
  async function save(_name, body) {
    if (!Object.keys(body).length) { toasts.info(t('common.noChanges')); editOpen = false; return; }
    busy = true;
    try { await api.put(base, body); toasts.ok(t('qu.updated')); editOpen = false; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
  /** @param {boolean} paused */
  const setPaused = (paused) => run(async () => { await api.put(base, { paused }); toasts.ok(t(paused ? 'qu.pausedOk' : 'qu.resumedOk')); });

  // ---- send a message
  let sendOpen = $state(false);
  let sendBody = $state('{\n  "hello": "world"\n}');
  /** @type {number|null} */ let sendDelay = $state(0);
  /** @type {number|null} */ let sendPriority = $state(0);
  let sendKey = $state('');
  /** @type {number|null} */ let sendTtl = $state(null);
  const draft = () => ({ body: parsed.value, delay: sendDelay, priority: sendPriority, key: sendKey, ttl: sendTtl });
  const parsed = $derived.by(() => { try { return { value: JSON.parse(sendBody), error: null }; } catch (e) { return { value: undefined, error: e instanceof Error ? e.message : String(e) }; } });
  async function send() {
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post(`${base}/messages`, QueueSend.request(draft())));
      if (r.deduplicated) toasts.info(t('qu.deduplicated')); else toasts.ok(t('qu.sent'));
      sendOpen = false;
      await reloadAll();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
  const purgeLabel = $derived(t(`qu.purgeWhat.${purgeWhat}`));
</script>

<Page help={t('help.page.queueDetail')} docs={sid} title={q ? q.name : t('qu.queue')} back="/atc-queue/{sid}">
  {#snippet actions()}
    <AuditLink targetId={id} />
    {#if q && session.isAdmin}
      <button class="btn primary" onclick={() => { sendOpen = true; }} disabled={busy}><Icon name="plus" size={16} /><span class="hide-m"> {t('qu.send')}</span></button>
      {#if d.depth.dead}<button class="btn" onclick={() => { confirm = 'redriveAll'; }} disabled={busy}><Icon name="history" size={16} /><span class="hide-m"> {t('qu.redriveAll')}</span></button>{/if}
      <RowMenu label={t('common.actions')} items={[
        { label: t('qu.edit'), icon: 'settings', run: openEdit },
        ...(fromElsewhere ? [{ label: t('qu.sendBackAll'), icon: 'undo', run: () => { confirm = 'sendBackAll'; } }] : []),
        q.paused ? { label: t('qu.resume'), icon: 'play', run: () => setPaused(false) } : { label: t('qu.pause'), icon: 'pause', run: () => { confirm = 'pause'; } },
        { label: t('qu.purgeReady'), icon: 'x', danger: true, run: () => { purgeWhat = 'ready'; confirm = 'purge'; } },
        { label: t('qu.purgeDead'), icon: 'x', danger: true, run: () => { purgeWhat = 'dead'; confirm = 'purge'; } },
        { label: t('qu.purgeAll'), icon: 'x', danger: true, run: () => { purgeWhat = 'all'; confirm = 'purge'; } },
        { label: t('qu.delete'), icon: 'trash', danger: true, run: () => { confirm = 'delete'; } },
      ]} />
    {/if}
    <RefreshButton onclick={reloadAll} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !q}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="grid stat-row">
        <Stat label={t('qu.ready')} value={fmt.int(d.depth.ready)} sub={d.oldestReadySec === null ? undefined : `${t('qu.oldest')}: ${fmt.duration(d.oldestReadySec)}`} />
        <Stat label={t('qu.delayed')} value={fmt.int(d.depth.delayed)} />
        <Stat label={t('qu.leased')} value={fmt.int(d.depth.leased)} />
        <Stat label={t('qu.dead')} value={fmt.int(d.depth.dead)} tone={d.depth.dead ? 'danger' : ''} />
        {#if q.maxDepth}<Stat label={t('qu.depth')} value={t('qu.depthOf', { n: fmt.int(total), max: fmt.int(q.maxDepth) })} sub="{fill}%" tone={fill >= 90 ? 'danger' : fill >= 70 ? 'warn' : ''} {fill} />{/if}
      </div>
      <Panel title={t('qu.settings')}>
        {#snippet aside()}<StatusBadge status={q.paused ? 'paused' : 'running'} label={q.paused ? t('qu.paused') : t('qu.running')} />{/snippet}
        {#if q.description}<p class="no-margin desc-line">{q.description}</p>{/if}
        <dl class="kv">
          <dt>{t('qu.visibility')}</dt><dd>{q.visibilitySec}</dd>
          <dt>{t('qu.maxAttempts')}</dt><dd>{q.maxAttempts}</dd>
          <dt>{t('qu.backoffBase')} / {t('qu.backoffMax')}</dt><dd>{q.backoffBaseSec} / {q.backoffMaxSec}</dd>
          <dt>{t('qu.defaultTtl')}</dt><dd>{q.defaultTtlSec ? fmt.duration(q.defaultTtlSec) : t('qu.never')}</dd>
          <dt>{t('qu.deadLetterQueue')}</dt><dd>{#if q.deadLetterQueue}<a class="mono" href="/atc-queue/{sid}/queues/{encodeURIComponent(q.deadLetterQueue)}">{q.deadLetterQueue}</a>{:else}<span class="faint">{t('qu.dlqNone')}</span>{/if}</dd>
          <dt>{t('qu.maxDepth')}</dt><dd>{q.maxDepth ? fmt.int(q.maxDepth) : t('qu.unlimited')}</dd>
          <dt>{t('qu.delivery')}</dt><dd class="small">{#if q.push}<span class="mono truncate" title={q.push.url}>{q.push.url}</span> · {t('qu.pushConcurrency')}: {q.push.concurrency} · {t('qu.pushTimeout')}: {q.push.timeoutMs ? fmt.ms(q.push.timeoutMs) : t('wh.serverDefault')}{#if q.push.retry} · {t('qu.pushRetry')}: {q.push.retry.maxAttempts} × {q.push.retry.backoffBaseSec}s…{q.push.retry.backoffCapSec}s{/if}{:else}{t('qu.pull')}{/if}</dd>
          {#each Object.entries(d.counters) as [k, v] (k)}<dt>{t(`qu.c.${k}`)}</dt><dd>{fmt.int(/** @type {number} */ (v))}</dd>{/each}
        </dl>
      </Panel>

      <Panel title={t('qu.messages')} flush>
        {#snippet aside()}
          <div class="seg">{#each STATES as s (s)}<button aria-pressed={state === s} onclick={() => { state = s; }}>{t(`qu.${s}`)}</button>{/each}</div>
        {/snippet}
        {#if messages.error}<ErrorBox error={messages.error} onretry={() => messages.load()} />
        {:else if messages.loading && !messages.items.length}<Skeleton rows={4} />
        {:else if !messages.items.length}<Empty icon="inbox" title={t('qu.noMessages')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('qu.body')}</th><th>{t('qu.attempts')}</th><th class="hide-m">{state === 'dead' ? t('qu.lastError') : t('qu.available')}</th><th class="hide-m">{t('qu.enqueued')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
            <tbody>
              {#each messages.items as m (m.id)}
                <LinkRow onopen={() => { shown = m; }}>
                  {#snippet primary()}<code class="truncate body">{JSON.stringify(m.body)}</code><div class="xs faint mono">{m.id}</div>{#if m.meta?.origin}<div class="xs warn-text">{t('qu.originNote', { queue: m.meta.origin.queue, attempts: m.meta.origin.attempts, reason: t(`qu.reason.${m.meta.origin.reason}`) })}</div>{:else if m.meta?.redrivenFrom}<div class="xs faint">{t('qu.redrivenFrom', { queue: m.meta.redrivenFrom })}</div>{/if}{/snippet}
                  <td>{m.attempts}{#if m.priority} <span class="xs faint">· p{m.priority}</span>{/if}</td>
                  <td class="hide-m small">{#if state === 'dead'}<span class="truncate err">{m.lastError ?? '–'}</span>{:else}<Time value={m.availableAt} />{/if}</td>
                  <td class="hide-m small"><Time value={m.enqueuedAt} /></td>
                  {#if session.isAdmin}<td class="right"><span role="presentation" onclick={(e) => e.stopPropagation()}>{#if m.state !== 'leased'}<RowMenu label={t('common.actions')} items={[
                    ...(m.state === 'dead' ? [{ label: t('qu.redrive'), icon: 'history', run: () => { target = m; confirm = 'redrive'; } }] : []),
                    ...(m.state === 'ready' && m.meta?.origin ? [{ label: t('qu.sendBack'), icon: 'undo', run: () => { target = m; confirm = 'sendBack'; } }] : []),
                    { label: t('qu.deleteMessage'), icon: 'trash', danger: true, run: () => { target = m; confirm = 'deleteMessage'; } },
                  ]} />{/if}</span></td>{/if}
                </LinkRow>
              {/each}
            </tbody>
          </table></div>
          <LoadMore list={messages} />
        {/if}
      </Panel>
    </div>
  {/if}
</Page>

<Dialog {failure} help={t('help.dialog.quMessage')} open={shown !== null} title={shown?.id ?? ''} onclose={() => { shown = null; }} wide>
  {#if shown}
    <div class="stack">
      <div class="row wrap tight"><StatusBadge status={shown.state} label={t(`qu.${shown.state}`)} /><span class="small">{t('qu.attempts')}: {shown.attempts}</span>{#if shown.dedupeKey}<span class="small">{t('qu.dedupe')}: <code>{shown.dedupeKey}</code></span>{/if}</div>
      <pre class="result">{JSON.stringify(shown.body, null, 2)}</pre>
      <dl class="kv">
        <dt>{t('qu.enqueuedBy')}</dt><dd class="mono small">{shown.enqueuedBy}</dd>
        <dt>{t('qu.enqueued')}</dt><dd><Time value={shown.enqueuedAt} mode="absolute" /></dd>
        <dt>{t('qu.available')}</dt><dd><Time value={shown.availableAt} mode="absolute" /></dd>
        {#if shown.leaseUntil}<dt>{t('qu.leaseUntil')}</dt><dd><Time value={shown.leaseUntil} mode="absolute" /></dd>{/if}
        <dt>{t('qu.expiresAt')}</dt><dd>{#if shown.expiresAt}<Time value={shown.expiresAt} mode="absolute" />{:else}<span class="faint">{t('qu.never')}</span>{/if}</dd>
        {#if shown.meta?.origin}<dt>{t('qu.origin')}</dt><dd class="small"><a class="mono" href="/atc-queue/{sid}/queues/{encodeURIComponent(shown.meta.origin.queue)}">{shown.meta.origin.queue}</a> · {t(`qu.reason.${shown.meta.origin.reason}`)} · {t('qu.attempts')}: {shown.meta.origin.attempts} · <Time value={shown.meta.origin.at} mode="absolute" />{#if shown.meta.origin.lastError}<div class="xs">{shown.meta.origin.lastError}</div>{/if}</dd>{/if}
        {#if shown.meta?.redrivenFrom}<dt>{t('qu.origin')}</dt><dd class="small">{t('qu.redrivenFrom', { queue: shown.meta.redrivenFrom })}</dd>{/if}
        {#if shown.lastError}<dt>{t('qu.lastError')}</dt><dd class="small">{shown.lastError}</dd>{/if}
      </dl>
    </div>
  {/if}
  {#snippet footer()}<button class="btn" onclick={() => { shown = null; }}>{t('common.close')}</button>{/snippet}
</Dialog>

<Dialog {failure} help={t('help.dialog.quSend')} open={sendOpen} title={t('qu.send')} onclose={() => { sendOpen = false; }} wide>
  <div class="stack">
    <p class="small muted no-margin">{t('qu.sendHint')}</p>
    <div class="field"><FieldLabel for="qs-body" help={t('help.qu.body')}>{t('qu.body')}</FieldLabel><textarea id="qs-body" class="textarea mono" rows="8" bind:value={sendBody} aria-invalid={parsed.error ? 'true' : undefined}></textarea>{#if parsed.error}<span class="error">{t('qu.invalidJson', { msg: parsed.error })}</span>{/if}</div>
    <div class="grid three-cols">
      <div class="field"><FieldLabel for="qs-delay" help={t('help.qu.delay')}>{t('qu.delay')}</FieldLabel><NumberInput id="qs-delay" {...QueueSend.RULES.delay} bind:value={sendDelay} /></div>
      <div class="field"><FieldLabel for="qs-prio" help={t('help.qu.priority')}>{t('qu.priority')}</FieldLabel><NumberInput id="qs-prio" {...QueueSend.RULES.priority} bind:value={sendPriority} /></div>
      <div class="field"><FieldLabel for="qs-key" help={t('help.qu.dedupe')}>{t('qu.dedupe')}</FieldLabel><input id="qs-key" class="input mono" bind:value={sendKey} maxlength="200" /></div>
      <div class="field"><FieldLabel for="qs-ttl" help={t('help.qu.ttl')}>{t('qu.ttl')}</FieldLabel><NumberInput id="qs-ttl" {...QueueSend.RULES.ttl} bind:value={sendTtl} placeholder={q?.defaultTtlSec ? String(q.defaultTtlSec) : t('qu.never')} /><span class="hint">{t('qu.ttlHint')}</span></div>
    </div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => { sendOpen = false; }} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={send} disabled={busy || parsed.error !== null || !QueueSend.valid(draft())}>{t('qu.send')}</button>
  {/snippet}
</Dialog>

<QueueForm {failure} open={editOpen} initial={q} queues={queueNames} {busy} onsubmit={save} onclose={() => { editOpen = false; }} />
<Confirm {failure} open={confirm === 'pause'} title={t('qu.pause')} message={t('qu.pauseDesc', { name: q?.name ?? '' })} danger irreversible={false} confirmLabel={t('qu.pause')} {busy} onconfirm={() => setPaused(true)} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'redrive'} title={t('qu.redrive')} message={t('qu.redriveDesc')} confirmLabel={t('qu.redrive')} {busy} onconfirm={() => redrive({ ids: [target.id] })} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'sendBack'} title={t('qu.sendBack')} message={t('qu.sendBackDesc', { queue: target?.meta?.origin?.queue ?? '' })} confirmLabel={t('qu.sendBack')} {busy} onconfirm={() => redrive({ ids: [target.id], back: true })} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'sendBackAll'} title={t('qu.sendBackAll')} message={t('qu.sendBackAllDesc', { name: q?.name ?? '' })} confirmLabel={t('qu.sendBackAll')} {busy} onconfirm={() => redrive({ all: true, back: true })} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'redriveAll'} title={t('qu.redriveAll')} message={t('qu.redriveAllDesc', { name: q?.name ?? '' })} confirmLabel={t('qu.redrive')} {busy} onconfirm={() => redrive({ all: true })} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'deleteMessage'} title={t('qu.deleteMessage')} message={t('qu.deleteMessageDesc')} danger confirmLabel={t('common.delete')} {busy} onconfirm={deleteMessage} oncancel={() => { confirm = null; target = null; }} />
<Confirm {failure} open={confirm === 'purge'} title={t('qu.purge')} message={t('qu.purgeDesc', { name: q?.name ?? '', what: purgeLabel })} danger typeWord={q?.name} confirmLabel={t('qu.purge')} {busy} onconfirm={purge} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('qu.delete')} message={t('qu.deleteDesc')} danger typeWord={q?.name} confirmLabel={t('common.delete')} {busy} onconfirm={deleteQueue} oncancel={() => { confirm = null; }} />

<style>
  .stat-row { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
  .no-margin { margin: 0; }
  .desc-line { margin-bottom: 10px; }
  .body { display: block; max-width: 360px; }
  .err { display: block; max-width: 220px; }
  .three-cols { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; }
</style>
