<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /**
   * The outcome of a chain verification. Events a plain read does not reproduce are listed by why
   * they stand: proven unchanged by the service, or accepted by a person (acknowledged). An admin can
   * acknowledge the event verification stops at; the service decides whether that is possible.
   */
  import Panel from '#lib/components/Panel.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @typedef {{ seq: number, id: string, kind: 'proven'|'acknowledged', text?: Record<string, string>, eventId?: string, by?: string, at?: string, reason?: string }} ChainException */
  /** @type {{ sid: string, verdict: { ok: boolean, checked: number, firstBroken: number|null, reason?: string, exceptions?: ChainException[] }, onacknowledged: () => void }} */
  let { sid, verdict, onacknowledged } = $props();
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const groups = $derived(/** @type {const} */ (['proven', 'acknowledged']).map((kind) => ({ kind, items: (verdict.exceptions ?? []).filter((x) => x.kind === kind) })).filter((g) => g.items.length));
  /** The seq being confirmed. @type {number|null} */
  let asking = $state(null);
  let busy = $state(false);

  /** @param {string} [reason] */
  async function acknowledge(reason) {
    busy = true;
    try {
      await api.post(`/services/${sid}/atc-audit/chain/acknowledgements`, { seq: asking, reason });
      toasts.ok(t('ev.ackDone', { seq: asking ?? '' }));
      asking = null;
      onacknowledged();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<div class="block-end">
  <Panel title={t('ev.verdict')}>
    <div class="row wrap">
      <StatusBadge status={verdict.ok ? 'success' : 'failure'} label={verdict.ok ? t('ev.chainOk') : t('ev.chainBroken')} />
      <span class="small muted grow">{verdict.ok ? t('ev.verifyOk', { n: fmt.int(verdict.checked) }) : t('ev.verifyBroken', { seq: verdict.firstBroken ?? '', reason: verdict.reason ?? '' })}</span>
      {#if !verdict.ok && verdict.firstBroken !== null && session.isAdmin}
        <button class="btn danger" onclick={() => { asking = verdict.firstBroken; }} disabled={busy}>{t('ev.ack', { seq: verdict.firstBroken })}</button>
      {/if}
    </div>
    {#each groups as g (g.kind)}
      <h3 class="subhead follows apart">{t(g.kind === 'proven' ? 'ev.exc.proven' : 'ev.exc.acknowledged')} ({fmt.int(g.items.length)})</h3>
      <p class="small muted no-margin">{t(g.kind === 'proven' ? 'ev.exc.provenDesc' : 'ev.exc.acknowledgedDesc')}</p>
      <ul class="exceptions">
        {#each g.items as x (x.seq)}
          <li>
            <a href="/atc-audit/{sid}/events/{x.id}" class="mono small">#{x.seq} · {x.id}</a>
            {#if x.kind === 'proven'}
              {#each Object.entries(x.text ?? {}) as [column, value] (column)}<code class="small">{column}: {JSON.stringify(value)}</code>{/each}
            {:else}
              <span class="small">{x.reason}</span>
              <span class="xs faint">{x.by} · {#if x.at}<Time value={x.at} />{/if} · <a href="/atc-audit/{sid}/events/{x.eventId}">{t('ev.ackEvent')}</a></span>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
  </Panel>
</div>

<Confirm {failure} open={asking !== null} title={t('ev.ack', { seq: asking ?? '' })} message={t('ev.ackMessage', { seq: asking ?? '' })} confirmLabel={t('ev.ackConfirm')}
  reasonLabel={t('ev.ackReason')} reasonHelp={t('help.audit.ackReason')} danger {busy} onconfirm={acknowledge} oncancel={() => { asking = null; }} />

<style>
  .exceptions { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 10px; }
  .exceptions li { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; justify-items: start; }
  .exceptions code { white-space: pre-wrap; }
</style>
