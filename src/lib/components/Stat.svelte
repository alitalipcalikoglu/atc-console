<script>
  /** `tone` colours the value; `subTone` the small print, for a warning that concerns part of the number (e.g. disabled items). */
  /** `fill` (0–100) draws a thin progress bar under the number, for a value that is a share of a limit (e.g. queue depth of max depth). */
  /** @type {{ label: string, value: string|number|null|undefined, sub?: string, tone?: 'ok'|'warn'|'danger'|'', subTone?: 'ok'|'warn'|'danger'|'', fill?: number|null }} */
  let { label, value, sub, tone = '', subTone = '', fill = null } = $props();
</script>

<div class="card stat">
  <div class="label">{label}</div>
  <div class="value {tone && value != null && value !== '–' ? `${tone}-text` : ''}">{value ?? '–'}</div>
  {#if sub}<div class="sub {subTone ? `${subTone}-text` : ''}">{sub}</div>{/if}
  {#if fill != null}<div class="progress fill" role="progressbar" aria-valuenow={Math.round(fill)} aria-valuemin="0" aria-valuemax="100" aria-label={label}><div style="width:{Math.min(100, Math.max(0, fill))}%"></div></div>{/if}
</div>

<style>
  .fill { margin-top: 10px; }
</style>
