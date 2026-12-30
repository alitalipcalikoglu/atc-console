<script>
  /**
   * Colour-codes well-known status words from the services. The text is the caller's `label` or, for
   * a word the dictionary knows, its translation; an unknown word is shown as the service sent it.
   * Neutral words get the plain tone (no dot), so a quiet state does not look like a signal.
   */
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ status: string|null|undefined, label?: string }} */
  let { status, label } = $props();
  /** @type {Record<string, string>} */
  const TONE = { sent: 'ok', active: 'ok', success: 'ok', public: 'info', queued: 'info', processing: 'warn', private: 'plain', failed: 'danger', failure: 'danger', denied: 'warn', disabled: 'danger', expired: 'warn', exhausted: 'warn', locked: 'danger', admin: 'info', viewer: 'plain', pending: 'info', running: 'warn', retrying: 'warn', succeeded: 'ok', skipped: 'plain', missed: 'warn', inactive: 'plain', cancelled: 'plain', scheduled: 'info', paused: 'warn', stale: 'warn', blocked: 'danger', dry_run: 'info', 'half-open': 'warn', override: 'info', found: 'ok', missing: 'warn', valid: 'ok', invalid: 'danger', loopback: 'plain', published: 'ok', draft: 'warn', ready: 'info', delayed: 'plain', leased: 'warn', dead: 'danger', ok: 'ok', up: 'ok', down: 'danger', degraded: 'warn', unknown: 'plain', open: 'danger', closed: 'plain', canceled: 'plain', partially_refunded: 'info', refunded: 'plain', applied: 'ok', ignored: 'plain', mismatch: 'danger', complete: 'ok', default: 'info', 'link-local': 'plain', multicast: 'plain', reserved: 'warn', unspecified: 'plain', critical: 'danger', warning: 'warn', error: 'danger', on: 'ok', off: 'plain', enabled: 'ok', true: 'ok', false: 'plain', confirmed: 'ok', unconfirmed: 'warn', approved: 'ok', rejected: 'danger', needs_response: 'warn', under_review: 'info', won: 'ok', lost: 'danger', requires_capture: 'warn', in_transit: 'info', paid: 'ok', warn: 'warn', danger: 'danger', info: 'info', corrupted: 'danger', refused: 'danger', unauthenticated: 'warn', excluded: 'plain', 'self-containing': 'warn', deferred: 'warn', mt: 'info', human: 'plain', pdfa: 'info', stored: 'ok' };
  const tone = $derived(TONE[status ?? ''] ?? 'plain');
  const text = $derived(label ?? (status ? (i18n.has(`status.${status}`) ? t(`status.${status}`) : status) : '–'));
</script>

<span class="badge {tone}">{text}</span>
