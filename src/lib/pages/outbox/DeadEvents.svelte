<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /**
   * Events a service could not hand to atc-webhook-out (payments, media and notify keep the same
   * shape): what each one held, why it failed, and a new set of attempts for one or for all of them.
   */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import LinkRow from '#lib/components/LinkRow.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import { api } from '#lib/client/api.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, type: 'atc-payments'|'atc-media'|'atc-notify' }} */
  let { sid, type } = $props();
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/${type}/outbox/dead`);
  /** Payments says which payment an event is about; the other two have no subject. */
  const withSubject = $derived(type === 'atc-payments');
  const list = new Paged(() => `${base}?limit=50`, (query, cursor) => api.get(`${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  $effect(() => { list.load(); });
  /** @type {any|null} */ let open = $state(null);
  /** One event, or every dead one. @type {any|'all'|null} */ let retrying = $state(null);
  let busy = $state(false);
  async function requeue() {
    if (!retrying) return;
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post(`${base}/requeue`, retrying === 'all' ? { all: true } : { seqs: [retrying.seq] }));
      toasts.ok(t('outbox.requeued', { n: fmt.int(r.requeued) }));
      open = null;
      retrying = null;
      await list.load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.deadEvents')} docs={sid} title={t('outbox.title')} desc={t('outbox.desc')} back="/{type}/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn" onclick={() => { retrying = 'all'; }} disabled={busy || !list.items.length} aria-label={t('outbox.retryAll')} title={t('outbox.retryAll')}><Icon name="undo" size={16} /><span class="hide-m"> {t('outbox.retryAll')}</span></button>{/if}
    <RefreshButton onclick={() => list.load()} />
  {/snippet}
  <Panel title={t('outbox.title')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.data}<Skeleton rows={4} />
    {:else if !list.items.length}<Empty icon="webhook" title={t('outbox.empty')} desc={t('outbox.emptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('outbox.event')}</th><th>{t('outbox.lastError')}</th><th class="hide-m">{t('outbox.attempts')}</th><th class="hide-m">{t('outbox.deadAt')}</th>{#if session.isAdmin}<th></th>{/if}</tr></thead>
        <tbody>{#each list.items as e (e.seq)}
          <LinkRow onopen={() => { open = e; }}>
            {#snippet primary()}<code>{e.type}</code><div class="xs faint mono">#{e.seq}</div>{/snippet}
            <td class="small"><div class="truncate err" title={e.lastError ?? ''}>{e.lastError ?? '–'}</div></td>
            <td class="hide-m small">{fmt.int(e.attempts)}</td>
            <td class="hide-m small nowrap"><Time value={e.deadAt} /></td>
            {#if session.isAdmin}<td class="right"><button class="btn sm" onclick={() => { retrying = e; }} disabled={busy} aria-label={t('outbox.retry')} title={t('outbox.retry')}><Icon name="undo" size={14} /><span class="hide-m"> {t('outbox.retry')}</span></button></td>{/if}
          </LinkRow>{/each}</tbody>
      </table></div>
      <LoadMore {list} />
    {/if}
  </Panel>
</Page>

<Dialog help={t('help.dialog.deadEvent')} wide open={open !== null} title={t('outbox.detail')} onclose={() => { open = null; }}>
  {#if open}
    <dl class="kv">
      <dt>{t('outbox.event')}</dt><dd><code>{open.type}</code></dd>
      <dt>{t('outbox.seq')}</dt><dd class="mono small">{open.seq}</dd>
      {#if withSubject && open.subject}<dt>{t('outbox.subject')}</dt><dd class="mono small">{open.subject}</dd>{/if}
      <dt>{t('outbox.attempts')}</dt><dd>{fmt.int(open.attempts)}</dd>
      <dt>{t('outbox.lastError')}</dt><dd class="small danger-text wrap-any">{open.lastError ?? '–'}</dd>
      <dt>{t('common.created')}</dt><dd><Time value={open.createdAt} mode="absolute" /></dd>
      <dt>{t('outbox.deadAt')}</dt><dd><Time value={open.deadAt} mode="absolute" /></dd>
    </dl>
    <h3 class="subhead">{t('outbox.data')}</h3>
    <pre class="result">{JSON.stringify(open.data, null, 2)}</pre>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => { open = null; }}>{t('common.close')}</button>
    {#if session.isAdmin}<button class="btn primary" onclick={() => { retrying = open; }} disabled={busy}>{t('outbox.retry')}</button>{/if}
  {/snippet}
</Dialog>

<Confirm {failure} open={retrying !== null} title={t(retrying === 'all' ? 'outbox.retryAll' : 'outbox.retry')} message={retrying === 'all' ? t('outbox.retryAllDesc') : t('outbox.retryDesc', { type: retrying?.type ?? '', seq: retrying?.seq ?? '' })} irreversible={false} confirmLabel={t('outbox.retry')} {busy} onconfirm={requeue} oncancel={() => { retrying = null; }} />

<style>
  .err { max-width: 260px; }
  @media (max-width: 600px) { .err { max-width: 110px; } }
  .wrap-any { overflow-wrap: anywhere; min-width: 0; }
</style>
