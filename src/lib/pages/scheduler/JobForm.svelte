<script>
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Create or edit a job. Editing sends only the fields that changed: re-sending an unchanged
   * schedule would recompute the next firing (and reject a one-shot that already fired).
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, sid: string, initial?: any, busy?: boolean, keyError?: string, targetKeys: string[], timezones: string[], onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, sid, initial = null, busy = false, keyError = '', targetKeys, timezones, onsubmit, onclose } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  const RULES = {
    timeoutMs: { min: 1000, max: 3_600_000 }, retryMax: { min: 0, max: 100 }, backoffSec: { min: 1 }, maxConcurrency: { min: 1, max: 64 },
    minIntervalSec: { min: 0, max: 604800 }, jitterSec: { min: 0, max: 300 }, disableAfterFailures: { min: 0, max: 1000 },
  };
  const fmt = $derived(new Fmt(i18n.lang));
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let name = $state('');
  let description = $state('');
  let tags = $state('');
  let mode = $state(/** @type {'cron'|'at'} */ ('cron'));
  let cron = $state('0 9 * * *');
  let timezone = $state('UTC');
  let at = $state('');
  let url = $state('');
  let method = $state('POST');
  let headers = $state('');
  let body = $state('');
  let targetKey = $state('');
  /** @type {number|null} */ let timeoutMs = $state(30000);
  /** @type {number|null} */ let retryMax = $state(3);
  /** @type {number|null} */ let backoffSec = $state(30);
  let enabled = $state(true);
  const MISFIRES = ['fire_now', 'skip', 'catch_up'];
  const OVERLAPS = ['skip', 'queue', 'replace'];
  let misfire = $state('fire_now');
  let overlap = $state('skip');
  /** @type {number|null} */ let maxConcurrency = $state(1);
  /** @type {number|null} */ let minIntervalSec = $state(0);
  /** @type {number|null} */ let jitterSec = $state(0);
  /** Empty on create = the server's DEFAULT_DISABLE_AFTER_FAILURES. @type {number|null} */ let disableAfterFailures = $state(null);
  /** A patch cannot ask for the server's default again, so an edit must name a number. */
  const disableRules = $derived({ ...RULES.disableAfterFailures, optional: !initial });
  /** What the service was last asked for; its refusal stands until the URL or the key changes. */
  let sent = $state('');
  const asked = $derived(JSON.stringify([url.trim(), targetKey]));
  $effect(() => {
    if (!open) return;
    sent = '';
    const j = initial;
    name = j?.name ?? ''; description = j?.description ?? ''; tags = (j?.tags ?? []).join(', '); enabled = j?.enabled ?? true;
    mode = j?.schedule?.at ? 'at' : 'cron'; cron = j?.schedule?.cron ?? '0 9 * * *';
    timezone = j?.schedule?.timezone ?? (timezones.includes(browserTz) ? browserTz : 'UTC'); at = Fmt.localInput(j?.schedule?.at);
    url = j?.target?.url ?? ''; method = j?.target?.method ?? 'POST';
    headers = Object.entries(j?.target?.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n');
    body = j?.target?.body === undefined ? '' : JSON.stringify(j.target.body, null, 2);
    targetKey = j?.targetKey ?? ''; timeoutMs = j?.timeoutMs ?? 30000; retryMax = j?.retry?.max ?? 3; backoffSec = j?.retry?.backoffSec ?? 30;
    misfire = j?.misfire ?? 'fire_now'; overlap = j?.overlap ?? 'skip'; maxConcurrency = j?.maxConcurrency ?? 1; minIntervalSec = j?.minIntervalSec ?? 0; jitterSec = j?.jitterSec ?? 0; disableAfterFailures = j?.disableAfterFailures ?? null;
  });
  const hasBody = $derived(method !== 'GET' && method !== 'DELETE');
  /** Parsed headers or the offending line. */
  const parsedHeaders = $derived.by(() => {
    /** @type {Record<string, string>} */ const out = {};
    for (const raw of headers.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const i = line.indexOf(':');
      if (i <= 0) return { error: t('sc.headersInvalid', { line }) };
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    return { value: out };
  });
  const parsedBody = $derived.by(() => {
    if (!hasBody || !body.trim()) return { value: undefined };
    try { return { value: JSON.parse(body) }; } catch { return { error: t('fl.invalidJson') }; }
  });
  const atError = $derived(mode === 'at' && at !== '' && Number.isNaN(Date.parse(at)) ? t('sl.invalidDate') : '');
  const numbersOk = $derived([
    [timeoutMs, RULES.timeoutMs], [retryMax, RULES.retryMax], [backoffSec, RULES.backoffSec], [maxConcurrency, RULES.maxConcurrency],
    [minIntervalSec, RULES.minIntervalSec], [jitterSec, RULES.jitterSec], [disableAfterFailures, disableRules],
  ].every(([value, rules]) => NumberField.valid(value, /** @type {import('#lib/client/number-field.js').NumberRules} */ (rules))));
  const valid = $derived(numbersOk && Boolean(url.trim()) && (initial || Boolean(name.trim())) && !parsedHeaders.error && !parsedBody.error && !atError && (mode === 'cron' ? Boolean(cron.trim()) : Boolean(at)));

  // Live preview of the next firings while the cron expression or timezone changes.
  /** @type {{ next: string[], error: string }} */ let preview = $state({ next: [], error: '' });
  let previewSeq = 0;
  $effect(() => {
    if (!open || mode !== 'cron') return;
    const expr = cron.trim();
    const tz = timezone;
    const seq = ++previewSeq;
    if (!expr) { preview = { next: [], error: '' }; return; }
    const timer = setTimeout(async () => {
      try {
        const r = /** @type {{ next: string[] }} */ (await api.get(`/services/${sid}/atc-scheduler/preview?${new URLSearchParams({ cron: expr, timezone: tz, count: '3' })}`));
        if (seq === previewSeq) preview = { next: r.next, error: '' };
      } catch (e) {
        if (seq === previewSeq) preview = { next: [], error: e instanceof Error ? e.message : String(e) };
      }
    }, 400);
    return () => clearTimeout(timer);
  });

  function build() {
    const atIso = mode === 'at' ? (at === Fmt.localInput(initial?.schedule?.at) ? initial.schedule.at : new Date(at).toISOString()) : null;
    const schedule = mode === 'cron' ? { cron: cron.trim(), timezone } : { at: atIso };
    const target = { url: url.trim(), method, headers: parsedHeaders.value ?? {}, ...(parsedBody.value === undefined ? {} : { body: parsedBody.value }) };
    const full = { description: description.trim(), tags: tags.split(',').map((s) => s.trim()).filter(Boolean), enabled, schedule, target, targetKey: targetKey || null, timeoutMs: Number(timeoutMs), retry: { max: Number(retryMax), backoffSec: Number(backoffSec) }, misfire, overlap, maxConcurrency: Number(maxConcurrency), minIntervalSec: Number(minIntervalSec), jitterSec: Number(jitterSec), ...(NumberField.empty(disableAfterFailures) ? {} : { disableAfterFailures: Number(disableAfterFailures) }) };
    if (!initial) return { name: name.trim(), ...full };
    const before = { description: initial.description, tags: initial.tags, enabled: initial.enabled, schedule: initial.schedule, target: initial.target, targetKey: initial.targetKey, timeoutMs: initial.timeoutMs, retry: initial.retry, misfire: initial.misfire, overlap: initial.overlap, maxConcurrency: initial.maxConcurrency, minIntervalSec: initial.minIntervalSec, jitterSec: initial.jitterSec, disableAfterFailures: initial.disableAfterFailures };
    /** @type {Record<string, unknown>} */ const patch = {};
    for (const k of /** @type {(keyof typeof full)[]} */ (Object.keys(full))) if (JSON.stringify(full[k]) !== JSON.stringify(before[k])) patch[k] = full[k];
    return patch;
  }
  function submit() { if (valid) { sent = asked; onsubmit(build()); } }
</script>

<Dialog help={t('help.dialog.job')} {open} title={initial ? t('sc.edit') : t('sc.create')} {onclose} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    {#if !initial}
      <div class="field"><FieldLabel for="jf-name" help={t('help.sc.name')}>{t('sc.name')}</FieldLabel><input id="jf-name" class="input mono" bind:value={name} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="nightly.report" /><span class="hint">{t('sc.nameHint')}</span></div>
    {/if}
    <div class="field"><FieldLabel for="jf-desc" help={t('help.sc.description')}>{t('fl.description')}</FieldLabel><input id="jf-desc" class="input" bind:value={description} maxlength="500" /></div>

    <div class="subhead">{t('sc.schedule')}<HelpTip text={t('help.sc.schedule')} /></div>
    <div class="seg" role="tablist"><button type="button" aria-pressed={mode === 'cron'} onclick={() => { mode = 'cron'; }}>{t('sc.recurring')}</button><button type="button" aria-pressed={mode === 'at'} onclick={() => { mode = 'at'; }}>{t('sc.oneShot')}</button></div>
    {#if mode === 'cron'}
      <div class="grid field-grid">
        <div class="field"><FieldLabel for="jf-cron" help={t('help.sc.cron')}>{t('sc.cron')}</FieldLabel><input id="jf-cron" class="input mono" bind:value={cron} required placeholder="0 9 * * mon-fri" aria-invalid={preview.error ? 'true' : undefined} /><span class="hint">{t('sc.cronHint')}</span></div>
        <div class="field"><FieldLabel for="jf-tz" help={t('help.sc.timezone')}>{t('sc.timezone')}</FieldLabel><select id="jf-tz" class="select" bind:value={timezone}>{#each timezones as z (z)}<option value={z}>{z}</option>{/each}</select></div>
      </div>
      <div class="field"><span class="small group-label">{t('sc.preview')}</span>
        {#if preview.error}<span class="error">{preview.error}</span>
        {:else if preview.next.length}<span class="small mono">{preview.next.map((x) => fmt.dateTime(x)).join(' · ')}</span>
        {:else}<span class="hint">–</span>{/if}</div>
    {:else}
      <div class="field"><FieldLabel for="jf-at" help={t('help.sc.at')}>{t('sc.at')}</FieldLabel><input id="jf-at" class="input" type="datetime-local" bind:value={at} required aria-invalid={atError ? 'true' : undefined} />{#if atError}<span class="error">{atError}</span>{:else}<span class="hint">{t('sc.atHint')}</span>{/if}</div>
    {/if}

    <div class="subhead">{t('sc.target')}</div>
    <div class="field"><FieldLabel for="jf-url" help={t('help.sc.url')}>{t('sc.url')}</FieldLabel><input id="jf-url" class="input mono" type="url" bind:value={url} required placeholder="https://api.example/reports/daily" /></div>
    <div class="field"><span class="small group-label">{t('sc.method')}<HelpTip text={t('help.sc.method')} /></span><div class="seg">{#each METHODS as m (m)}<button type="button" aria-pressed={method === m} onclick={() => { method = m; }}>{m}</button>{/each}</div></div>
    <div class="grid field-grid wider">
      <div class="field"><FieldLabel for="jf-headers" help={t('help.sc.headers')}>{t('sc.headers')} <span class="faint">({t('common.optional')})</span></FieldLabel><textarea id="jf-headers" class="textarea mono" rows="3" bind:value={headers} placeholder="X-Tenant: shop-1" aria-invalid={parsedHeaders.error ? 'true' : undefined}></textarea>{#if parsedHeaders.error}<span class="error">{parsedHeaders.error}</span>{:else}<span class="hint">{t('sc.headersHint')}</span>{/if}</div>
      <div class="field"><FieldLabel for="jf-body" help={t('help.sc.body')}>{t('sc.body')} <span class="faint">({t('common.optional')})</span></FieldLabel><textarea id="jf-body" class="textarea mono" rows="3" bind:value={body} disabled={!hasBody} placeholder={'{ "full": true }'} aria-invalid={parsedBody.error ? 'true' : undefined}></textarea>{#if parsedBody.error}<span class="error">{parsedBody.error}</span>{:else if !hasBody}<span class="hint">{t('sc.bodyHint')}</span>{/if}</div>
    </div>
    <div class="grid field-grid narrow">
      <div class="field"><FieldLabel for="jf-key" help={t('help.sc.targetKey')}>{t('sc.targetKey')}</FieldLabel><select id="jf-key" class="select" bind:value={targetKey} aria-invalid={keyError && sent === asked ? 'true' : undefined} aria-describedby={keyError && sent === asked ? 'jf-key-error' : undefined}><option value="">{t('sc.noTargetKey')}</option>{#each targetKeys as k (k)}<option value={k}>{k}</option>{/each}</select>{#if keyError && sent === asked}<span class="error" id="jf-key-error" role="alert" {@attach (el) => el.scrollIntoView({ block: 'nearest' })}>{keyError}</span>{:else}<span class="hint">{t('sc.targetKeyHint')}</span>{/if}</div>
      <div class="field"><FieldLabel for="jf-timeout" help={t('help.sc.timeout')}>{t('sc.timeout')}</FieldLabel><NumberInput id="jf-timeout" {...RULES.timeoutMs} bind:value={timeoutMs} /></div>
      <div class="field"><FieldLabel for="jf-retry" help={t('help.sc.retry')}>{t('sc.retryMax')}</FieldLabel><NumberInput id="jf-retry" {...RULES.retryMax} bind:value={retryMax} /></div>
      <div class="field"><FieldLabel for="jf-backoff" help={t('help.sc.backoff')}>{t('sc.backoff')}</FieldLabel><NumberInput id="jf-backoff" {...RULES.backoffSec} bind:value={backoffSec} /><span class="hint">{t('sc.retryHint')}</span></div>
    </div>
    <div class="subhead">{t('sc.policies')}</div>
    <div class="grid field-grid narrow">
      <div class="field"><FieldLabel for="jf-misfire" help={t('help.sc.misfire')}>{t('sc.misfire')}</FieldLabel><select id="jf-misfire" class="select" bind:value={misfire}>{#each MISFIRES as m (m)}<option value={m}>{t(`sc.misfire.${m}`)}</option>{/each}</select></div>
      <div class="field"><FieldLabel for="jf-overlap" help={t('help.sc.overlap')}>{t('sc.overlap')}</FieldLabel><select id="jf-overlap" class="select" bind:value={overlap}>{#each OVERLAPS as o (o)}<option value={o}>{t(`sc.overlap.${o}`)}</option>{/each}</select></div>
      <div class="field"><FieldLabel for="jf-conc" help={t('help.sc.maxConcurrency')}>{t('sc.maxConcurrency')}</FieldLabel><NumberInput id="jf-conc" {...RULES.maxConcurrency} bind:value={maxConcurrency} /></div>
      <div class="field"><FieldLabel for="jf-minint" help={t('help.sc.minInterval')}>{t('sc.minInterval')}</FieldLabel><NumberInput id="jf-minint" {...RULES.minIntervalSec} bind:value={minIntervalSec} /></div>
      <div class="field"><FieldLabel for="jf-jitter" help={t('help.sc.jitter')}>{t('sc.jitter')}</FieldLabel><NumberInput id="jf-jitter" {...RULES.jitterSec} bind:value={jitterSec} /></div>
      <div class="field"><FieldLabel for="jf-daf" help={t('help.sc.disableAfterFailures')}>{t('sc.disableAfterFailures')}</FieldLabel><NumberInput id="jf-daf" {...disableRules} bind:value={disableAfterFailures} placeholder={initial ? '' : t('wh.serverDefault')} /><span class="hint">{t('sc.zeroNever')}</span></div>
    </div>
    <div class="field"><FieldLabel for="jf-tags" help={t('help.sc.tags')}>{t('sl.tags')} <span class="faint">({t('sl.tagsHint')})</span></FieldLabel><input id="jf-tags" class="input" bind:value={tags} placeholder="reports, nightly" /></div>
    {#if !initial}<CheckField id="jf-enabled" bind:checked={enabled} help={t('help.sc.startEnabled')}>{t('sc.startEnabled')}</CheckField>{/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('sc.create')}</button>
  {/snippet}
</Dialog>
