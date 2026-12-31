<script>
  import { Changes } from '#lib/client/changes.js';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create a queue (name + settings) or edit an existing queue's settings. `queues` lists the names a dead-letter queue can be picked from. */
  import { untrack } from 'svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import CheckField from '#lib/components/CheckField.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, queues?: string[], onsubmit: (name: string, body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, queues = [], onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  const RULES = {
    visibilitySec: { min: 1, max: 43200 }, maxAttempts: { min: 1, max: 100 }, backoffBaseSec: { min: 0, max: 86400 }, backoffMaxSec: { min: 0, max: 604800 },
    defaultTtlSec: { min: 0, max: 31536000 }, maxDepth: { min: 0, max: 100000000 },
    pushConcurrency: { min: 1, max: 32 }, pushMaxAttempts: { min: 1, max: 100 }, pushBackoffBase: { min: 0, max: 86400 }, pushBackoffCap: { min: 0, max: 604800 },
    /** Empty = the server's default. */
    pushTimeoutMs: { min: 500, max: 120000, optional: true },
  };
  let name = $state('');
  let description = $state('');
  /** @type {number|null} */ let visibilitySec = $state(30);
  /** @type {number|null} */ let maxAttempts = $state(5);
  /** @type {number|null} */ let backoffBaseSec = $state(5);
  /** @type {number|null} */ let backoffMaxSec = $state(900);
  // Push delivery: the queue POSTs due messages to `pushUrl`, signed with the secret (kept when left empty on edit).
  let pushOn = $state(false);
  let pushUrl = $state('');
  let pushSecret = $state('');
  /** @type {number|null} */ let pushConcurrency = $state(1);
  let pushRetryOn = $state(false);
  /** @type {number|null} */ let pushMaxAttempts = $state(5);
  /** @type {number|null} */ let pushBackoffBase = $state(5);
  /** @type {number|null} */ let pushBackoffCap = $state(900);
  /** @type {number|null} */ let pushTimeoutMs = $state(null);
  // Lifecycle: TTL, dead-letter target and depth cap.
  /** @type {number|null} */ let defaultTtlSec = $state(0);
  let deadLetterQueue = $state('');
  /** @type {number|null} */ let maxDepth = $state(0);
  /** Candidates for the dead-letter queue: every other queue, plus the current target even when the list does not know it. */
  const dlqOptions = $derived([...new Set([...(initial?.deadLetterQueue ? [initial.deadLetterQueue] : []), ...queues])].filter((n) => n !== (initial?.name ?? name.trim())));
  $effect(() => {
    if (!open) return;
    untrack(() => {
      name = initial?.name ?? ''; description = initial?.description ?? '';
      visibilitySec = initial?.visibilitySec ?? 30; maxAttempts = initial?.maxAttempts ?? 5;
      backoffBaseSec = initial?.backoffBaseSec ?? 5; backoffMaxSec = initial?.backoffMaxSec ?? 900;
      pushOn = Boolean(initial?.push); pushUrl = initial?.push?.url ?? 'https://'; pushSecret = ''; pushConcurrency = initial?.push?.concurrency ?? 1;
      pushRetryOn = Boolean(initial?.push?.retry); pushMaxAttempts = initial?.push?.retry?.maxAttempts ?? 5; pushBackoffBase = initial?.push?.retry?.backoffBaseSec ?? 5; pushBackoffCap = initial?.push?.retry?.backoffCapSec ?? 900; pushTimeoutMs = initial?.push?.timeoutMs ?? null;
      defaultTtlSec = initial?.defaultTtlSec ?? 0; deadLetterQueue = initial?.deadLetterQueue ?? ''; maxDepth = initial?.maxDepth ?? 0;
      opened = initial ? fields() : {};
    });
  });
  const secretOk = $derived(pushSecret.length >= 32 && pushSecret.length <= 256 || (pushSecret === '' && Boolean(initial?.push)));
  const retryOk = $derived(!pushRetryOn || (NumberField.valid(pushMaxAttempts, RULES.pushMaxAttempts) && NumberField.valid(pushBackoffBase, RULES.pushBackoffBase) && NumberField.valid(pushBackoffCap, RULES.pushBackoffCap) && Number(pushBackoffCap) >= Number(pushBackoffBase)));
  const pushOk = $derived(!pushOn || (/^https?:\/\/[^\s/]+/.test(pushUrl.trim()) && secretOk && NumberField.valid(pushConcurrency, RULES.pushConcurrency) && retryOk && NumberField.valid(pushTimeoutMs, RULES.pushTimeoutMs)));
  const numbersOk = $derived([
    [visibilitySec, RULES.visibilitySec], [maxAttempts, RULES.maxAttempts], [backoffBaseSec, RULES.backoffBaseSec], [backoffMaxSec, RULES.backoffMaxSec],
    [defaultTtlSec, RULES.defaultTtlSec], [maxDepth, RULES.maxDepth],
  ].every(([value, rules]) => NumberField.valid(value, /** @type {import('#lib/client/number-field.js').NumberRules} */ (rules))));
  const valid = $derived((initial || /^[a-z][a-z0-9._-]{0,63}$/.test(name.trim())) && numbersOk && Number(backoffMaxSec) >= Number(backoffBaseSec) && pushOk);
  /** Only send `push` when it changes: on → settings, off after on → null. */
  const pushBody = () => (pushOn ? { push: { url: pushUrl.trim(), concurrency: Number(pushConcurrency), ...(pushSecret ? { secret: pushSecret } : {}), retry: pushRetryOn ? { maxAttempts: Number(pushMaxAttempts), backoffBaseSec: Number(pushBackoffBase), backoffCapSec: Number(pushBackoffCap) } : null, timeoutMs: NumberField.value(pushTimeoutMs) } } : initial?.push ? { push: null } : {});
  /** What an edit would have sent when the dialog opened. @type {Record<string, unknown>} */
  let opened = {};
  const fields = () => ({ description: description.trim(), visibilitySec: Number(visibilitySec), maxAttempts: Number(maxAttempts), backoffBaseSec: Number(backoffBaseSec), backoffMaxSec: Number(backoffMaxSec), defaultTtlSec: Number(defaultTtlSec), deadLetterQueue: deadLetterQueue || null, maxDepth: Number(maxDepth), ...pushBody() });
  const submit = () => onsubmit(initial ? initial.name : name.trim(), initial ? Changes.of(fields(), opened) : fields());
</script>

<Dialog help={t('help.dialog.quQueue')} {open} {failure} title={initial ? t('qu.edit') : t('qu.create')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (valid) submit(); }}>
    {#if !initial}<div class="field"><FieldLabel for="qf-name" help={t('help.qu.name')}>{t('qu.name')}</FieldLabel><input id="qf-name" class="input mono" bind:value={name} required pattern={'[a-z][a-z0-9._\\-]{0,63}'} placeholder="emails" /><span class="hint">{t('qu.nameHint')}</span></div>{/if}
    <div class="field"><FieldLabel for="qf-desc" help={t('help.qu.description')}>{t('qu.description')}</FieldLabel><input id="qf-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="grid two-cols">
      <div class="field"><FieldLabel for="qf-vis" help={t('help.qu.visibility')}>{t('qu.visibility')}</FieldLabel><NumberInput id="qf-vis" {...RULES.visibilitySec} bind:value={visibilitySec} /><span class="hint">{t('qu.visibilityHint')}</span></div>
      <div class="field"><FieldLabel for="qf-att" help={t('help.qu.maxAttempts')}>{t('qu.maxAttempts')}</FieldLabel><NumberInput id="qf-att" {...RULES.maxAttempts} bind:value={maxAttempts} /><span class="hint">{t('qu.maxAttemptsHint')}</span></div>
      <div class="field"><FieldLabel for="qf-bb" help={t('help.qu.backoffBase')}>{t('qu.backoffBase')}</FieldLabel><NumberInput id="qf-bb" {...RULES.backoffBaseSec} bind:value={backoffBaseSec} /></div>
      <div class="field"><FieldLabel for="qf-bm" help={t('help.qu.backoffMax')}>{t('qu.backoffMax')}</FieldLabel><NumberInput id="qf-bm" {...RULES.backoffMaxSec} bind:value={backoffMaxSec} /><span class="hint">{t('qu.backoffHint')}</span></div>
      <div class="field"><FieldLabel for="qf-ttl" help={t('help.qu.defaultTtl')}>{t('qu.defaultTtl')}</FieldLabel><NumberInput id="qf-ttl" {...RULES.defaultTtlSec} bind:value={defaultTtlSec} /><span class="hint">{t('qu.defaultTtlHint')}</span></div>
      <div class="field"><FieldLabel for="qf-depth" help={t('help.qu.maxDepth')}>{t('qu.maxDepth')}</FieldLabel><NumberInput id="qf-depth" {...RULES.maxDepth} bind:value={maxDepth} /><span class="hint">{t('qu.maxDepthHint')}</span></div>
    </div>
    <div class="field"><FieldLabel for="qf-dlq" help={t('help.qu.deadLetterQueue')}>{t('qu.deadLetterQueue')}</FieldLabel><select id="qf-dlq" class="select mono" bind:value={deadLetterQueue}><option value="">{t('qu.dlqNone')}</option>{#each dlqOptions as n (n)}<option value={n}>{n}</option>{/each}</select><span class="hint">{t('qu.dlqHint')}</span></div>
    <div class="field"><CheckField id="qf-push" bind:checked={pushOn} help={t('help.qu.push')}>{t('qu.push')}</CheckField><span class="hint">{t('qu.pushHint')}</span></div>
    {#if pushOn}
      <div class="field"><FieldLabel for="qf-push-url" help={t('help.qu.pushUrl')}>{t('qu.pushUrl')}</FieldLabel><input id="qf-push-url" class="input mono" bind:value={pushUrl} maxlength="2048" /></div>
      <div class="grid two-cols">
        <div class="field"><FieldLabel for="qf-push-secret" help={t('help.qu.pushSecret')}>{t('qu.pushSecret')}</FieldLabel><input id="qf-push-secret" class="input mono" type="password" autocomplete="new-password" bind:value={pushSecret} maxlength="256" placeholder={initial?.push ? t('qu.pushSecretKeep') : ''} aria-invalid={pushSecret && !secretOk ? 'true' : undefined} /><span class="hint">{t('qu.pushSecretHint')}</span></div>
        <div class="field"><FieldLabel for="qf-push-conc" help={t('help.qu.pushConcurrency')}>{t('qu.pushConcurrency')}</FieldLabel><NumberInput id="qf-push-conc" {...RULES.pushConcurrency} bind:value={pushConcurrency} /></div>
        <div class="field"><FieldLabel for="qf-push-timeout" help={t('help.qu.pushTimeout')}>{t('qu.pushTimeout')}</FieldLabel><NumberInput id="qf-push-timeout" {...RULES.pushTimeoutMs} bind:value={pushTimeoutMs} placeholder={t('wh.serverDefault')} /><span class="hint">{t('qu.pushTimeoutHint')}</span></div>
      </div>
      <div class="field"><CheckField id="qf-push-retry" bind:checked={pushRetryOn} help={t('help.qu.pushRetry')}>{t('qu.pushRetry')}</CheckField><span class="hint">{t('qu.pushRetryHint')}</span></div>
      {#if pushRetryOn}
        <div class="grid two-cols">
          <div class="field"><FieldLabel for="qf-pr-att" help={t('help.qu.pushMaxAttempts')}>{t('qu.maxAttempts')}</FieldLabel><NumberInput id="qf-pr-att" {...RULES.pushMaxAttempts} bind:value={pushMaxAttempts} /></div>
          <div class="field"><FieldLabel for="qf-pr-base" help={t('help.qu.pushBackoffBase')}>{t('qu.backoffBase')}</FieldLabel><NumberInput id="qf-pr-base" {...RULES.pushBackoffBase} bind:value={pushBackoffBase} /></div>
          <div class="field"><FieldLabel for="qf-pr-cap" help={t('help.qu.pushBackoffCap')}>{t('qu.pushBackoffCap')}</FieldLabel><NumberInput id="qf-pr-cap" {...RULES.pushBackoffCap} bind:value={pushBackoffCap} invalid={Number(pushBackoffCap) < Number(pushBackoffBase)} /></div>
        </div>
      {/if}
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('qu.create')}</button>
  {/snippet}
</Dialog>

<style>
  .two-cols { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
</style>
