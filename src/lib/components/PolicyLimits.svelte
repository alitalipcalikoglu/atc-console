<script>
  /**
   * What a ratelimit policy or override allows, as badges: one per window for a sliding rule, the
   * capacity and refill or drain rate for a bucket. `rule` is a policy (with `algorithm`, `refillPerSec`,
   * `drainPerSec`) or an override (with `rate`; give the policy's `algorithm` to tell refill from drain).
   */
  import { Fmt } from '#lib/client/format.js';
  import { LimitRows } from '#lib/client/limits.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ rule: { algorithm?: string, limits?: { window: number, limit: number }[], capacity?: number|null, refillPerSec?: number|null, drainPerSec?: number|null, rate?: number|null }, algorithm?: string }} */
  let { rule, algorithm } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const alg = $derived(rule.algorithm ?? algorithm);
  const rate = $derived(rule.refillPerSec ?? rule.drainPerSec ?? rule.rate ?? null);
  const draining = $derived(alg === 'leaky_bucket' || (rule.drainPerSec ?? null) !== null);
  /** @param {{ window: number, limit: number }} l */
  const label = (l) => { const s = LimitRows.split(l.window); return `${fmt.int(l.limit)}/${s.n}${t(`rl.unit.${s.unit}`)}`; };
</script>

{#if rule.limits?.length}
  {#each rule.limits as l (l.window)}<span class="badge plain mono">{label(l)}</span>{/each}
{:else if rule.capacity != null}
  <span class="badge plain mono">{t('rl.capacityShort')} {fmt.int(rule.capacity)}</span>
  {#if rate !== null}<span class="badge plain mono">{draining ? '−' : '+'}{fmt.int(rate)}/s</span>{/if}
{/if}
