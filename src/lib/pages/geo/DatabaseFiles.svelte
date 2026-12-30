<script>
  /**
   * The geo service's side files next to the IP database: the scheduled MMDB refresh (when it last
   * ran, with what result, when it runs next), the network flags list and the time zone polygons.
   * Each shows only when it is configured.
   */
  import Time from '#lib/components/Time.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ db: any }} */
  let { db } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const refresh = $derived(db?.refresh?.enabled ? db.refresh : null);
  const flags = $derived(db?.flags?.configured ? db.flags : null);
  const zones = $derived(db?.timezones?.configured ? db.timezones : null);
</script>

{#if refresh}
  <dl class="kv">
    <dt>{t('ge.refresh')}</dt><dd>{t('ge.refreshEvery', { h: fmt.int(refresh.everyHours) })}{#if refresh.running} · <span class="badge info">{t('ge.refreshRunning')}</span>{/if}</dd>
    <dt>{t('ge.refreshLast')}</dt><dd>{#if refresh.lastAttemptAt}<StatusBadge status={refresh.lastResult} /> <Time value={refresh.lastAttemptAt} />{:else}<span class="faint">{t('sl.never')}</span>{/if}</dd>
    {#if refresh.lastError}<dt>{t('ge.refreshError')}</dt><dd class="small danger-text">{refresh.lastError}</dd>{/if}
    {#if refresh.lastSuccessAt}<dt>{t('ge.refreshSuccess')}</dt><dd><Time value={refresh.lastSuccessAt} /></dd>{/if}
    {#if refresh.nextAt}<dt>{t('ge.refreshNext')}</dt><dd><Time value={refresh.nextAt} /></dd>{/if}
    {#if refresh.runs}<dt>{t('ge.refreshRuns')}</dt><dd class="small">{t('ge.refreshRunsValue', { updated: fmt.int(refresh.runs.updated ?? 0), unchanged: fmt.int(refresh.runs.unchanged ?? 0), failed: fmt.int(refresh.runs.failed ?? 0) })}</dd>{/if}
  </dl>
{/if}
{#if flags}
  <dl class="kv">
    <dt>{t('ge.flagsFile')}</dt><dd>{#if flags.loaded}{t('ge.flagsEntries', { n: fmt.int(flags.entries) })}{#if flags.byFlag}<span class="xs faint age">({Object.entries(flags.byFlag).map(([k, n]) => `${k} ${n}`).join(', ')})</span>{/if}{:else}<span class="danger-text small">{flags.error ?? t('ge.notLoaded')}</span>{/if}</dd>
    {#if flags.loadedAt}<dt>{t('ge.loadedAt')}</dt><dd><Time value={flags.loadedAt} /></dd>{/if}
  </dl>
{/if}
{#if zones}
  <dl class="kv">
    <dt>{t('ge.tzFile')}</dt><dd>{#if zones.loaded}{t('ge.tzFileValue', { zones: fmt.int(zones.zones), polygons: fmt.int(zones.polygons) })}{:else}<span class="danger-text small">{zones.error ?? t('ge.notLoaded')}</span>{/if}</dd>
  </dl>
{/if}

<style>
  .age { margin-left: .35em; }
</style>
