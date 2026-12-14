<script>
  /** Delivery state of a render job's completion event: sent ok, failed danger, pending info, disabled muted. */
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ status: 'pending'|'sent'|'failed'|'disabled' }} */
  let { status } = $props();
</script>

<StatusBadge status={status === 'disabled' ? 'inactive' : status} label={t(`rd.event.${status}`)} />
