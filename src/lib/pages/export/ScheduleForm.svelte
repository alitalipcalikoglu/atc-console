<script>
  import PersonalSources from '#lib/components/PersonalSources.svelte';
  import { Changes } from '#lib/client/changes.js';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create or edit a recurring export: name, cron with its time zone, what to do with missed runs, source, output options, the source's filters, completion e-mail and the enabled switch. */
  import { untrack } from 'svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import ExportFilters from './ExportFilters.svelte';
  import ExportOutput from './ExportOutput.svelte';
  import { ExportOptions } from '#lib/client/export-options.js';
  import { TimeZones } from '#lib/client/time-zones.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  const session = useSession();
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sources: any[], initial?: any, busy?: boolean, error?: any, onsubmit: (body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, sources, initial = null, busy = false, error = null, onsubmit, onclose, failure = undefined } = $props();
  const PRESETS = ['@hourly', '@daily', '@weekly', '@monthly'];
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let name = $state('');
  let cron = $state('0 6 * * *');
  let timezone = $state(TimeZones.local());
  let catchUp = $state('none');
  let enabled = $state(true);
  let source = $state('');
  let format = $state('csv');
  /** @type {Record<string, string>} */ let filters = $state({});
  /** @type {Record<string, string>} */ let picked = $state({});
  let compress = $state(false);
  let bom = $state(false);
  let delimiter = $state(',');
  let email = $state('');
  $effect(() => {
    if (!open) return;
    untrack(() => {
      name = initial?.name ?? ''; cron = initial?.cron ?? '0 6 * * *'; timezone = initial?.timezone ?? TimeZones.local(); catchUp = initial?.catchUp ?? 'none'; enabled = initial?.enabled ?? true; source = initial?.source ?? sources[0]?.id ?? '';
      ({ format, picked, compress, bom, delimiter } = ExportOptions.state(initial));
      filters = { ...(initial?.filters ?? {}) }; email = initial?.notifyEmail ?? '';
      opened = initial ? fields(true) : {};
    });
  });
  const zones = $derived(TimeZones.list([timezone]));
  const spec = $derived(sources.find((s) => s.id === source));
  const missing = $derived(Object.entries(spec?.filters ?? {}).some(([n, f]) => /** @type {any} */ (f).required && !(filters[n] ?? '').trim()));
  /** @param {string} id */
  function pickSource(id) { source = id; filters = {}; picked = {}; if (!(sources.find((s) => s.id === id)?.formats ?? ['csv']).includes(format)) format = 'csv'; }
  /** What an edit would have sent when the dialog opened. @type {Record<string, unknown>} */
  let opened = {};
  /** @param {boolean} update */
  function fields(update) {
    const f = Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    return {
      cron: cron.trim(), timezone, catchUp, source, enabled, filters: f,
      ...ExportOptions.body({ format, columns: spec?.columns ?? [], picked, compress, bom, delimiter }, update),
      ...(name.trim() ? { name: name.trim() } : update ? { name: null } : {}),
      ...(email.trim() ? { notifyEmail: email.trim() } : update ? { notifyEmail: null } : {}),
    };
  }
  function submit() {
    if (initial === null) { onsubmit(fields(false)); return; }
    const next = fields(true);
    const patch = Changes.of(next, opened);
    // Columns, filters and CSV options belong to their source and format: they travel together.
    if ('source' in patch || 'format' in patch) Object.assign(patch, { source: next.source, format: next.format, filters: next.filters, ...('columns' in next ? { columns: next.columns } : {}), ...('compress' in next ? { compress: next.compress } : {}), ...('csv' in next ? { csv: next.csv } : {}) });
    onsubmit(patch);
  }
</script>

<Dialog help={t('help.dialog.schedule')} {open} {failure} title={initial ? t('ex.editSchedule') : t('ex.createSchedule')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !sources.length}<p class="small muted">{t('ex.noSources')}</p>{:else}
      <div class="field"><FieldLabel for="sf-name" help={t('help.ex.scheduleName')}>{t('ex.name')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="sf-name" class="input" bind:value={name} maxlength="100" /></div>
      <div class="field"><FieldLabel for="sf-cron" help={t('help.ex.cron')}>{t('ex.cron')}</FieldLabel>
        <input id="sf-cron" class="input mono" bind:value={cron} required maxlength="100" placeholder="0 6 * * *" />
        <span class="row wrap presets">{#each PRESETS as p (p)}<button type="button" class="btn sm ghost mono" onclick={() => { cron = p; }}>{p}</button>{/each}</span>
        {#if error?.code === 'INVALID_CRON'}<span class="error">{t('ex.invalidCron')}</span>{:else}<span class="hint">{t('ex.cronHint')}</span>{/if}</div>
      <div class="field"><FieldLabel for="sf-tz" help={t('help.ex.timezone')}>{t('ex.timezone')}</FieldLabel>
        <select id="sf-tz" class="select mono" bind:value={timezone} aria-invalid={error?.code === 'INVALID_TIMEZONE' ? 'true' : undefined}>{#each zones as z (z)}<option value={z}>{z}</option>{/each}</select>
        {#if error?.code === 'INVALID_TIMEZONE'}<span class="error">{t('ex.invalidTimezone')}</span>{/if}</div>
      <div class="field"><FieldLabel for="sf-catchup" help={t('help.ex.catchUp')}>{t('ex.catchUp')}</FieldLabel>
        <select id="sf-catchup" class="select" bind:value={catchUp}>{#each ['none', 'one', 'all'] as c (c)}<option value={c}>{t(`ex.catchUp.${c}`)}</option>{/each}</select>
        <span class="hint">{t(`ex.catchUpHint.${catchUp}`)}</span></div>
      <div class="field"><span class="small field-label">{t('ex.enabled')}<HelpTip text={t('help.ex.enabled')} /></span><Switch checked={enabled} label={t('ex.enabled')} onchange={(next) => { enabled = next; }} /></div>
      <div class="field"><FieldLabel for="sf-source" help={t('help.ex.source')}>{t('ex.source')}</FieldLabel>
        <select id="sf-source" class="select" value={source} onchange={(e) => pickSource(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{#each sources as s (s.id)}<option value={s.id}>{s.label} ({s.id}){s.personal ? ` · ${t('ex.personal')}` : ''}</option>{/each}</select><PersonalSources {sources} /></div>
      <ExportOutput {spec} bind:format bind:picked bind:compress bind:bom bind:delimiter prefix="sf" />
      <ExportFilters {spec} bind:filters prefix="sf" />
      <div class="field"><FieldLabel for="sf-email" help={t('help.ex.email')}>{t('ex.notifyEmail')}</FieldLabel><input id="sf-email" class="input" type="email" bind:value={email} maxlength="254" placeholder="ops@example.com" /><span class="hint">{t('ex.notifyHint')}</span></div>
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !session.isAdmin || !source || missing || !cron.trim()}>{initial ? t('common.save') : t('ex.createSchedule')}</button>
  {/snippet}
</Dialog>

<style>
  .field-label { font-weight: 550; color: var(--text-2); }
  .presets { gap: 6px; }
</style>
