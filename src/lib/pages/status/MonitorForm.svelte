<script>
  import { Changes } from '#lib/client/changes.js';
  import { FormValidation } from '#lib/client/validation.js';
  import { AlertWebhook } from '#lib/client/alert-webhook.js';
  /** Create a monitor (kind, id + settings) or edit one. A seeded monitor's URL is fixed by MONITOR_SEEDS; the kind is fixed once created. */
  import { untrack } from 'svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import Dialog from '#lib/components/Dialog.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (id: string, body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  const RULES = {
    intervalSec: { min: 10, max: 86400 }, timeoutMs: { min: 500, max: 60000 }, graceSec: { min: 0, max: 86400 },
    warnDays: { min: 1, max: 365 }, failThreshold: { min: 1, max: 20 },
  };
  /** @type {'http'|'tcp'|'tls'|'dns'|'heartbeat'} */ let kind = $state('http');
  /** @type {'A'|'AAAA'|'CNAME'|'MX'|'TXT'|'NS'} */ let dnsType = $state('A');
  let id = $state('');
  let name = $state('');
  let description = $state('');
  let url = $state('');
  /** @type {'GET'|'HEAD'} */ let method = $state('GET');
  /** @type {number|null} */ let intervalSec = $state(60);
  /** @type {number|null} */ let timeoutMs = $state(5000);
  let expect = $state('200');
  let expectText = $state('');
  /** @type {number|null} */ let warnDays = $state(14);
  /** @type {number|null} */ let graceSec = $state(60);
  /** One missed ping is a loss: the next would be a whole interval later. @param {boolean} forHeartbeat */
  const defaultThreshold = (forHeartbeat) => (forHeartbeat ? 1 : 2);
  /** @type {number|null} */ let failThreshold = $state(defaultThreshold(false));
  let isPublic = $state(false);
  // Own alert routing. The webhook URL may carry a token, so it is write-only: the form knows only whether one is set.
  let routeOn = $state(false);
  let emails = $state('');
  /** @type {'all'|'down_only'} */ let severity = $state('all');
  let webhookUrl = $state('');
  let removeWebhook = $state(false);
  $effect(() => {
    if (!open) return;
    untrack(() => {
      kind = initial?.kind ?? 'http';
      id = initial?.id ?? ''; name = initial?.name ?? ''; description = initial?.description ?? ''; url = initial?.url ?? (kind === 'http' ? 'https://' : 'https://');
      method = initial?.method ?? 'GET'; intervalSec = initial?.intervalSec ?? 60; timeoutMs = initial?.timeoutMs ?? 5000;
      expect = (initial?.expectStatus ?? [200]).join(', '); expectText = initial?.expectText ?? ''; warnDays = initial?.warnDays ?? 14; graceSec = initial?.graceSec ?? 60;
      failThreshold = initial?.failThreshold ?? defaultThreshold(false); wasHeartbeat = false; isPublic = initial?.public ?? false; dnsType = initial?.dnsType ?? 'A';
      routeOn = Boolean(initial?.alerts); emails = (initial?.alerts?.emails ?? []).join(', '); severity = initial?.alerts?.severity ?? 'all'; webhookUrl = ''; removeWebhook = false;
      opened = initial ? fields() : {};
    });
  });
  const seeded = $derived(initial?.origin === 'env');
  const heartbeat = $derived(kind === 'heartbeat');
  const statuses = $derived(expect.split(/[\s,]+/).filter(Boolean).map(Number));
  const statusesOk = $derived(kind !== 'http' || (statuses.length > 0 && statuses.length <= 20 && statuses.every((n) => Number.isInteger(n) && n >= 100 && n <= 599)));
  const urlOk = $derived(heartbeat || (kind === 'dns' ? /^[A-Za-z0-9]([A-Za-z0-9-]{0,62}\.)*[A-Za-z0-9-]{1,63}\.?$/.test(url.trim()) : /^https?:\/\/[^\s/]+/.test(url.trim())));
  const textOk = $derived(!expectText || method === 'GET');
  const webhookSet = $derived(Boolean(initial?.alerts?.webhookSet));
  const emailList = $derived(emails.split(/[\s,;]+/).filter(Boolean));
  const emailsOk = $derived(!routeOn || (emailList.length <= 10 && emailList.every((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254)));
  const webhookOk = $derived(!routeOn || AlertWebhook.valid(webhookUrl));
  const valid = $derived((initial || /^[a-z0-9][a-z0-9-]{0,63}$/.test(id.trim())) && (seeded || urlOk) && statusesOk && textOk && emailsOk && webhookOk && NumberField.valid(intervalSec, RULES.intervalSec) && NumberField.valid(failThreshold, RULES.failThreshold)
    && (heartbeat ? NumberField.valid(graceSec, RULES.graceSec) : NumberField.valid(timeoutMs, RULES.timeoutMs) && Number(timeoutMs) <= Number(intervalSec) * 1000)
    && (kind !== 'tls' || NumberField.valid(warnDays, RULES.warnDays)));
  let wasHeartbeat = false;
  /** Carry the defaults that depend on the kind; what was typed stays. */
  function kindChanged() {
    if (kind === 'dns' && url === 'https://') url = ''; else if (kind !== 'dns' && !url) url = 'https://';
    if (heartbeat !== wasHeartbeat && failThreshold === defaultThreshold(wasHeartbeat)) failThreshold = defaultThreshold(heartbeat);
    wasHeartbeat = heartbeat;
  }
  /** What an edit would have sent when the dialog opened. @type {Record<string, unknown>} */
  let opened = {};
  function fields() {
    /** @type {Record<string, unknown>} */
    const body = { name: name.trim() || (initial ? initial.name : id.trim()), description: description.trim(), intervalSec: Number(intervalSec), failThreshold: Number(failThreshold), public: isPublic };
    if (!initial) body.kind = kind;
    if (heartbeat) body.graceSec = Number(graceSec);
    else {
      body.timeoutMs = Number(timeoutMs);
      if (kind === 'http') { body.method = method; body.expectStatus = statuses; body.expectText = expectText.trim() || null; }
      if (kind === 'tls') body.warnDays = Number(warnDays);
      if (kind === 'dns') body.dnsType = dnsType;
      if (!seeded) body.url = url.trim();
    }
    if (routeOn) {
      /** @type {Record<string, unknown>} */
      const alerts = { emails: emailList, severity };
      if (webhookUrl.trim()) alerts.webhookUrl = webhookUrl.trim();
      else if (webhookSet && removeWebhook) alerts.webhookUrl = null;
      else if (webhookSet) alerts.keepWebhook = true;
      body.alerts = alerts;
    } else if (initial?.alerts) body.alerts = null;
    return body;
  }
  function submit() {
    const body = fields();
    onsubmit(initial ? initial.id : id.trim(), initial ? Changes.of(body, opened) : body);
  }
</script>

<Dialog help={t('help.dialog.stMonitor')} {open} {failure} title={initial ? t('stx.edit') : t('stx.create')} {onclose} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (valid) submit(); }}>
    <div class="grid two-cols">
      {#if !initial}<div class="field"><FieldLabel for="mf-id" help={t('help.st.id')}>{t('stx.id')}</FieldLabel><input id="mf-id" class="input mono" bind:value={id} required placeholder="shop-api" /><span class="hint">{t('stx.idHint')}</span></div>{/if}
      {#if !initial}<div class="field"><FieldLabel for="mf-kind" help={t('help.st.kind')}>{t('stx.kind')}</FieldLabel><select id="mf-kind" class="select" bind:value={kind} onchange={kindChanged}>{#each ['http', 'tcp', 'tls', 'dns', 'heartbeat'] as k (k)}<option value={k}>{t(`stx.k.${k}`)}</option>{/each}</select><span class="hint">{t('stx.kindHint')}</span></div>{/if}
      <div class="field"><FieldLabel for="mf-name" help={t('help.st.name')}>{t('stx.name')}</FieldLabel><input id="mf-name" class="input" bind:value={name} maxlength="100" placeholder={initial?.name ?? t('stx.namePlaceholder')} /><span class="hint">{t('stx.nameHint')}</span></div>
    </div>
    {#if !heartbeat}
      <div class="field"><FieldLabel for="mf-url" help={t('help.st.target')}>{kind === 'http' ? t('stx.url') : kind === 'dns' ? t('stx.dnsHost') : t('stx.targetHost')}</FieldLabel><input id="mf-url" class="input mono" bind:value={url} maxlength="2000" disabled={seeded} aria-invalid={!seeded && url && !urlOk ? 'true' : undefined} />{#if seeded}<span class="hint">{t('stx.urlSeeded')}</span>{:else if kind === 'dns'}<span class="hint">{t('stx.dnsHostHint')}</span>{:else if kind !== 'http'}<span class="hint">{t('stx.targetHostHint')}</span>{/if}</div>
    {/if}
    <div class="field"><FieldLabel for="mf-desc" help={t('help.st.description')}>{t('stx.description')}</FieldLabel><input id="mf-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="grid three-cols">
      {#if kind === 'http'}<div class="field"><FieldLabel for="mf-method" help={t('help.st.method')}>{t('stx.method')}</FieldLabel><select id="mf-method" class="select" bind:value={method}><option value="GET">GET</option><option value="HEAD">HEAD</option></select></div>{/if}
      <div class="field"><FieldLabel for="mf-int" help={t('help.st.interval')}>{heartbeat ? t('stx.heartbeatInterval') : t('stx.interval')}</FieldLabel><NumberInput id="mf-int" {...RULES.intervalSec} bind:value={intervalSec} /></div>
      {#if heartbeat}
        <div class="field"><FieldLabel for="mf-grace" help={t('help.st.grace')}>{t('stx.graceSec')}</FieldLabel><NumberInput id="mf-grace" {...RULES.graceSec} bind:value={graceSec} /><span class="hint">{t('stx.graceHint')}</span></div>
      {:else}
        <div class="field"><FieldLabel for="mf-to" help={t('help.st.timeout')}>{t('stx.timeout')}</FieldLabel><NumberInput id="mf-to" {...RULES.timeoutMs} bind:value={timeoutMs} invalid={intervalSec !== null && Number(timeoutMs) > Number(intervalSec) * 1000} /></div>
      {/if}
      {#if kind === 'http'}<div class="field"><FieldLabel for="mf-exp" help={t('help.st.expect')}>{t('stx.expect')}</FieldLabel><input id="mf-exp" class="input mono" bind:value={expect} aria-invalid={!statusesOk ? 'true' : undefined} /><span class="hint">{t('stx.expectHint')}</span></div>{/if}
      {#if kind === 'dns'}<div class="field"><FieldLabel for="mf-dns" help={t('help.st.dnsType')}>{t('stx.dnsType')}</FieldLabel><select id="mf-dns" class="select" bind:value={dnsType}>{#each ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'] as d (d)}<option value={d}>{d}</option>{/each}</select></div>{/if}
      {#if kind === 'tls'}<div class="field"><FieldLabel for="mf-warn" help={t('help.st.warnDays')}>{t('stx.warnDays')}</FieldLabel><NumberInput id="mf-warn" {...RULES.warnDays} bind:value={warnDays} /></div>{/if}
      <div class="field"><FieldLabel for="mf-th" help={t('help.st.threshold')}>{t('stx.threshold')}</FieldLabel><NumberInput id="mf-th" {...RULES.failThreshold} bind:value={failThreshold} /><span class="hint">{t('stx.thresholdHint')}</span></div>
    </div>
    {#if kind === 'http'}
      <div class="field"><FieldLabel for="mf-text" help={t('help.st.expectText')}>{t('stx.expectText')}</FieldLabel><input id="mf-text" class="input" bind:value={expectText} maxlength="200" aria-invalid={!textOk ? 'true' : undefined} /><span class="hint">{t('stx.expectTextHint')}</span></div>
    {/if}
    <CheckField id="mf-public" bind:checked={isPublic} help={t('help.st.public')}>{t('stx.publicHint')}</CheckField>
    <CheckField id="mf-route" bind:checked={routeOn} help={t('help.st.route')}>{t('stx.routeOwn')}</CheckField>
    {#if routeOn}
      <div class="stack route">
        <div class="field"><FieldLabel for="mf-emails" help={t('help.st.routeEmails')}>{t('stx.routeEmails')}</FieldLabel><input id="mf-emails" class="input mono" bind:value={emails} placeholder="ops@example.com, oncall@example.com" aria-invalid={emailsOk ? undefined : 'true'} /><span class="hint">{emailsOk ? t('stx.routeEmailsHint') : t('stx.routeEmailsInvalid')}</span></div>
        <div class="field"><FieldLabel for="mf-sev" help={t('help.st.routeSeverity')}>{t('stx.routeSeverity')}</FieldLabel><select id="mf-sev" class="select" bind:value={severity}><option value="all">{t('stx.routeSev.all')}</option><option value="down_only">{t('stx.routeSev.down_only')}</option></select></div>
        <div class="field"><FieldLabel for="mf-hook" help={t('help.st.routeWebhook')}>{t('stx.routeWebhook')}</FieldLabel>
          <input id="mf-hook" class="input mono" type="password" autocomplete="off" bind:value={webhookUrl} placeholder={webhookSet ? t('stx.routeWebhookKeep') : 'https://hooks.example.com/status'} aria-invalid={webhookOk ? undefined : 'true'} />
          {#if !webhookOk}<span class="error">{t('stx.routeWebhookHttps')}</span>{/if}
          <span class="hint row wrap tight"><StatusBadge status={webhookSet ? 'on' : 'off'} label={webhookSet ? t('stx.secretSet') : t('stx.secretNotSet')} /> {t('stx.routeWebhookHint')}</span>
        </div>
        {#if webhookSet}<CheckField id="mf-hook-rm" bind:checked={removeWebhook} help={t('help.st.routeWebhookRemove')} disabled={Boolean(webhookUrl.trim())}>{t('stx.routeWebhookRemove')}</CheckField>{/if}
      </div>
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('stx.create')}</button>
  {/snippet}
</Dialog>

<style>
  .route { padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); }
  .two-cols { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
  .three-cols { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
</style>
