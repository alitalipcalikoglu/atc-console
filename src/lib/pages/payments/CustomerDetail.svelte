<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** One saved customer: identity, metadata, the saved payment methods read live from Stripe (detach through Confirm), anonymizing and a link to the customer's payments. */
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import AuditLink from '#lib/components/AuditLink.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Time from '#lib/components/Time.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  const session = useSession();
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const base = $derived(`/services/${sid}/atc-payments/customers/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  const d = $derived(/** @type {any} */ (res.data));
  const c = $derived(d?.customer);
  $effect(() => { res.load(); });
  let anonymizing = $state(false);
  /** Payments that still carry personal data after the last call; the service stops after 25 s. */
  let remaining = $state(0);
  async function anonymize() {
    busy = true;
    try {
      const r = /** @type {any} */ (await api.post(`${base}/anonymize`, {}));
      remaining = r.remaining;
      if (r.remaining > 0) toasts.info(t('pm.custAnonymizePartial', { n: r.remaining }));
      else toasts.ok(t('pm.custAnonymized', { payments: r.paymentsAnonymized, methods: r.paymentMethodsDetached }));
      anonymizing = false;
    } catch (e) { failure.show(e); } finally { busy = false; await res.load(); }
  }
  const metadata = $derived(c ? Object.entries(c.metadata ?? {}) : []);
  let busy = $state(false);
  /** The saved method awaiting detach confirmation. @type {any} */ let detaching = $state(null);
  async function detach() {
    busy = true;
    try { await api.delete(`${base}/payment-methods/${encodeURIComponent(detaching.id)}`); toasts.ok(t('pm.detached')); detaching = null; await res.load(); } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.paymentCustomer')} docs={sid} title={c?.email ?? c?.name ?? t('pm.customer')} back="/atc-payments/{sid}/customers">
  {#snippet actions()}
    <AuditLink targetId={id} />
    {#if c && session.isAdmin}<button class="btn danger" onclick={() => { anonymizing = true; }} disabled={busy} aria-label={t('pm.custAnonymize')} title={t('pm.custAnonymize')}><Icon name="shield" size={16} /><span class="hide-m"> {t('pm.custAnonymize')}</span></button>{/if}
    <a class="btn" href="/atc-payments/{sid}?customer={id}" aria-label={t('pm.customerPayments')} title={t('pm.customerPayments')}><Icon name="card" size={16} /><span class="hide-m"> {t('pm.customerPayments')}</span></a>
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !c}<Skeleton rows={6} />
  {:else}
    <div class="stack">
      {#if remaining > 0}<Notice tone="warn" icon="alert">{t('pm.custAnonymizePartial', { n: remaining })}</Notice>
      {:else if c.anonymizedAt}<Notice icon="shield">{t('pm.custAnonymizedOn')} <Time value={c.anonymizedAt} mode="absolute" /></Notice>{/if}
      <Panel title={t('pm.details')}>
        <dl class="kv">
          <dt>{t('pm.id')}</dt><dd class="row ref"><span class="mono small truncate">{c.id}</span><CopyButton text={c.id} /></dd>
          <dt>{t('common.email')}</dt><dd class="small">{c.email ?? '–'}</dd>
          <dt>{t('common.name')}</dt><dd class="small">{c.name ?? '–'}</dd>
          <dt>Stripe</dt><dd class="row ref"><span class="mono small truncate" title={c.provider.id}>{c.provider.id}</span><CopyButton text={c.provider.id} /></dd>
          <dt>{t('pm.createdBy')}</dt><dd class="mono small">{c.createdBy}</dd>
          <dt>{t('pm.created')}</dt><dd><Time value={c.createdAt} mode="absolute" /></dd>
          <dt>{t('pm.updated')}</dt><dd><Time value={c.updatedAt} /></dd>
          {#each metadata as [k, v] (k)}<dt class="mono">{k}</dt><dd class="small">{v}</dd>{/each}
        </dl>
      </Panel>
      <Panel title={t('pm.methods')} flush>
        {#if !d.methods.length}<Empty icon="card" title={t('pm.noMethods')} desc={t('pm.noMethodsDesc')} />
        {:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('pm.method')}</th><th class="hide-m">{t('pm.expires')}</th><th>{t('pm.created')}</th><th></th></tr></thead>
            <tbody>{#each d.methods as m (m.id)}<tr>
              <td class="nowrap">{m.brand ? m.brand.toUpperCase() : m.type}{#if m.last4}&nbsp;•••• {m.last4}{/if}<div class="xs faint mono">{m.id}</div></td>
              <td class="hide-m small">{m.expMonth && m.expYear ? `${String(m.expMonth).padStart(2, '0')}/${m.expYear}` : '–'}</td>
              <td class="small nowrap"><Time value={m.createdAt} /></td>
              <td class="nowrap">{#if session.isAdmin}<button class="btn sm danger" disabled={busy} onclick={() => { detaching = m; }}>{t('pm.detach')}</button>{/if}</td>
            </tr>{/each}</tbody>
          </table></div>
        {/if}
      </Panel>
    </div>
  {/if}
</Page>

<Confirm {failure} open={detaching !== null} title={t('pm.detachTitle')} message={t('pm.detachDesc', { method: detaching ? `${detaching.brand ? detaching.brand.toUpperCase() : detaching.type}${detaching.last4 ? ` •••• ${detaching.last4}` : ''}` : '' })} danger confirmLabel={t('pm.detach')} {busy} onconfirm={detach} oncancel={() => { detaching = null; }} />
<Confirm {failure} open={anonymizing} title={t('pm.custAnonymizeTitle')} message={t('pm.custAnonymizeDesc')} danger typeWord={c?.id ?? ''} confirmLabel={t('pm.custAnonymize')} {busy} onconfirm={anonymize} oncancel={() => { anonymizing = false; }} />

<style>
  .ref { min-width: 0; gap: 6px; }
</style>
