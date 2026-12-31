<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** The row menu of a run in a list: Cancel (admin, only while the run can be cancelled), always through Confirm. */
  import RowMenu from '#lib/components/RowMenu.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import { api } from '#lib/client/api.js';
  import { SchedulerRuns } from '#lib/client/scheduler-runs.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, run: any, ondone: () => void }} */
  let { sid, run, ondone } = $props();
  const failure = new DialogError();
  const session = useSession();
  let confirm = $state(false);
  let busy = $state(false);
  async function cancel() {
    busy = true;
    try {
      const out = /** @type {any} */ (await api.post(`/services/${sid}/atc-scheduler/runs/${encodeURIComponent(run.id)}/cancel`, {}));
      toasts.ok(out?.run?.cancelRequested ? t('sc.cancelRequested') : t('sc.cancelled'));
      confirm = false; ondone();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

{#if session.isAdmin && SchedulerRuns.cancellable(run)}
  <span role="presentation" onclick={(e) => e.stopPropagation()}><RowMenu label={t('common.actions')} items={[{ label: t('sc.cancel'), icon: 'x', danger: true, run: () => { confirm = true; } }]} /></span>
  <Confirm {failure} open={confirm} title={t('sc.cancel')} message={run.status === 'running' ? t('sc.cancelRunningDesc') : t('sc.cancelDesc')} danger confirmLabel={t('sc.cancel')} {busy} onconfirm={cancel} oncancel={() => { confirm = false; }} />
{/if}
