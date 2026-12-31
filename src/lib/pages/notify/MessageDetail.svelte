<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const res = new Resource(() => api.get(`/services/${sid}/atc-notify/messages/${id}`));
  $effect(() => { res.load(); });
  const m = $derived(/** @type {any} */ (res.data));
  async function retry() { try { res.data = await api.post(`/services/${sid}/atc-notify/messages/${id}/retry`); toasts.ok(t('notify.retryDone')); } catch (e) { failure.show(e); } }
  let confirmCancel = $state(false);
  let busy = $state(false);
  const cancellable = $derived(m?.status === 'scheduled' || m?.status === 'queued');
  async function cancel() {
    busy = true;
    try { res.data = await api.post(`/services/${sid}/atc-notify/messages/${id}/cancel`); toasts.ok(t('notify.cancelled')); confirmCancel = false; } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.notifyMessage')} docs={sid} title={t('notify.message')} back="/atc-notify/{sid}">
  {#snippet actions()}
    {#if m?.status === 'failed' && session.isAdmin}<button class="btn primary" onclick={retry}><Icon name="refresh" size={16} /> {t('notify.retry')}</button>{/if}
    {#if cancellable && session.isAdmin}<button class="btn danger" onclick={() => { confirmCancel = true; }}><Icon name="x" size={16} /> {t('notify.cancel')}</button>{/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !m}<Skeleton rows={8} />
  {:else}
    <div class="stack">
    <div class="card"><div class="card-body">
      <div class="row wrap toolbar apart"><StatusBadge status={m.status} label={t(`notify.${m.status}`)} /><span class="mono small muted">{m.id}</span><CopyButton text={m.id} /></div>
      <dl class="kv">
        <dt>{t('notify.template')}</dt><dd><code>{m.template}</code></dd>
        {#if m.keyId}<dt>{t('notify.sender')}</dt><dd><code>{m.keyId}</code></dd>{/if}
        <dt>{t('notify.to')}</dt><dd>{m.to.join(', ')}</dd>
        <dt>{t('notify.attempts')}</dt><dd>{m.attempts} / {m.maxAttempts}</dd>
        {#if m.sendAt}<dt>{t('notify.sendAt')}</dt><dd><Time value={m.sendAt} mode="absolute" /></dd>{/if}
        {#if m.nextAttemptAt}<dt>{t('notify.nextAttempt')}</dt><dd><Time value={m.nextAttemptAt} /></dd>{/if}
        {#if m.lastError}<dt>{t('notify.lastError')}</dt><dd class="danger-text small">{m.lastError}</dd>{/if}
        {#if m.providerId}<dt>{t('notify.provider')}</dt><dd class="mono small">{m.providerId}</dd>{/if}
        <dt>{t('common.created')}</dt><dd><Time value={m.createdAt} mode="absolute" /></dd>
        <dt>{t('common.updated')}</dt><dd><Time value={m.updatedAt} mode="absolute" /></dd>
        {#if m.sentAt}<dt>{t('notify.sent')}</dt><dd><Time value={m.sentAt} mode="absolute" /></dd>{/if}
      </dl>
    </div></div>
    {#if m.rejected?.length}
      <Panel title={t('notify.rejected')} flush>
        {#if m.status === 'failed'}<div class="retry-note"><Notice tone="warn">{t('notify.retryRejected')}</Notice></div>{/if}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('notify.recipient')}</th><th>{t('notify.reply')}</th></tr></thead>
          <tbody>
            {#each m.rejected as r, i (i)}
              <tr>
                <td><div class="xs faint">{t(`notify.field.${r.field}`)}</div><div class="address">{r.email ?? t('notify.addressHidden')}</div></td>
                <td><span class="row wrap"><span class="mono small">{r.error}</span><StatusBadge status={r.permanent ? 'refused' : 'deferred'} /></span></td>
              </tr>
            {/each}
          </tbody>
        </table></div>
      </Panel>
    {/if}
    </div>
  {/if}
</Page>

<Confirm {failure} open={confirmCancel} title={t('notify.cancel')} message={t('notify.cancelDesc', { to: m?.to.join(', ') ?? '' })} danger confirmLabel={t('notify.cancel')} {busy} onconfirm={cancel} oncancel={() => { confirmCancel = false; }} />

<style>
  .retry-note { padding: 12px 16px; }
  .address { overflow-wrap: anywhere; min-width: 130px; }
</style>
