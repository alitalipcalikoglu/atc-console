<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { api } from '#lib/client/api.js';
  import { SchedulerRuns } from '#lib/client/scheduler-runs.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const fmt = $derived(new Fmt(i18n.lang));
  const base = $derived(`/services/${sid}/atc-scheduler/runs/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  $effect(() => { res.load(); });
  const r = $derived(/** @type {any} */ (res.data)?.run);
  const cancellable = $derived(SchedulerRuns.cancellable(r));
  let busy = $state(false);
  let confirm = $state(false);
  async function cancel() {
    busy = true;
    try { const out = /** @type {any} */ (await api.post(`${base}/cancel`, {})); toasts.ok(out?.run?.cancelRequested ? t('sc.cancelRequested') : t('sc.cancelled')); confirm = false; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.schedulerRun')} docs={sid} title="{t('sc.run')} #{id}" back="/atc-scheduler/{sid}/jobs/{r?.job ?? ''}">
  {#snippet actions()}
    {#if session.isAdmin && cancellable}<button class="btn danger" onclick={() => { confirm = true; }} disabled={busy}><Icon name="x" size={16} /><span class="hide-m"> {t('sc.cancel')}</span></button>{/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !r}<Skeleton rows={8} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row wrap toolbar">
          <StatusBadge status={r.status} label={t(`sc.status.${r.status}`)} />
          <span class="badge plain">{t(`sc.trigger.${r.trigger}`)}</span>
          <span class="badge plain">{t('sc.attempt')} {r.attempt}/{r.maxAttempts}</span>
          {#if r.cancelRequested && r.status === 'running'}<StatusBadge status="processing" label={t('sc.cancelRequested')} />{/if}
        </div>
        <dl class="kv">
          <dt>{t('sc.job')}</dt><dd><a href="/atc-scheduler/{sid}/jobs/{r.job}" class="mono">{r.job}</a></dd>
          <dt>{t('sc.scheduledFor')}</dt><dd><Time value={r.scheduledFor} mode="absolute" /> <span class="faint small">(<Time value={r.scheduledFor} />)</span></dd>
          <dt>{t('sc.started')}</dt><dd>{#if r.startedAt}<Time value={r.startedAt} mode="absolute" />{:else}<span class="faint">–</span>{/if}</dd>
          <dt>{t('sc.finished')}</dt><dd>{#if r.finishedAt}<Time value={r.finishedAt} mode="absolute" /> · {fmt.ms(r.durationMs)}{:else}<span class="faint">–</span>{/if}</dd>
          {#if r.nextAttemptAt}<dt>{t('sc.nextAttempt')}</dt><dd><Time value={r.nextAttemptAt} mode="absolute" /> <span class="faint small">(<Time value={r.nextAttemptAt} />)</span></dd>{/if}
          <dt>HTTP</dt><dd class="mono">{r.httpStatus ?? '–'}</dd>
          {#if r.error}<dt>{t('sc.error')}</dt><dd class="danger-text break-word">{r.error}</dd>{/if}
          {#if r.response}<dt>{t('sc.response')}</dt><dd><pre class="result">{r.response}</pre></dd>{/if}
        </dl>
      </div></div>

      <Panel title={t('sc.attempts')} flush>
        {#if !r.attempts.length}<Empty icon="history" title={t('common.noAttempts')} />{:else}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>#</th><th>{t('sc.started')}</th><th>{t('sc.duration')}</th><th>HTTP</th><th>{t('sc.error')}</th></tr></thead>
          <tbody>{#each r.attempts as a (a.n)}<tr><td class="mono small">{a.n}</td><td class="nowrap"><Time value={a.startedAt} mode="absolute" /></td><td class="small">{fmt.ms(a.durationMs)}</td><td class="mono small">{a.httpStatus ?? '–'}</td><td class="small truncate cap-2xl" title={a.error ?? ''}>{#if a.error}<span class="danger-text">{a.error}</span>{:else}<span class="faint">–</span>{/if}</td></tr>{/each}</tbody>
        </table></div>{/if}
      </Panel>
    </div>
  {/if}
</Page>

<Confirm {failure} open={confirm} title={t('sc.cancel')} message={r?.status === 'running' ? t('sc.cancelRunningDesc') : t('sc.cancelDesc')} danger confirmLabel={t('sc.cancel')} busy={busy} onconfirm={cancel} oncancel={() => { confirm = false; }} />
