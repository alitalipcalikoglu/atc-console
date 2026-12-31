<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Create or edit a subscription. Editing sends only the fields that changed; the receiver credential is write-only and sent only when replaced or cleared. */
  import Dialog from '#lib/components/Dialog.svelte';
  import CheckField from '#lib/components/CheckField.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import { WebhookFilter } from '#lib/client/webhook-filter.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  const ATTEMPTS = { min: 1, max: 50 };
  const BACKOFF = { min: 1 };
  /** Empty = the server's default. */
  const TIMEOUT = { min: 1000, max: 120000, optional: true };
  /** 0 = no limit. */
  const PER_SECOND = { min: 0, max: 10000 };
  let name = $state('');
  let description = $state('');
  let url = $state('');
  let events = $state('');
  let headers = $state('');
  let enabled = $state(true);
  // Delivery policy
  let retryOn = $state(false);
  /** @type {number|null} */ let maxAttempts = $state(8);
  /** @type {number|null} */ let backoffBaseSec = $state(30);
  /** @type {number|null} */ let backoffCapSec = $state(3600);
  /** @type {number|null} */ let timeoutMs = $state(null);
  /** @type {number|null} */ let maxPerSecond = $state(0);
  let filter = $state('');
  // Receiver credential: `keep` leaves the stored one alone, `none` clears it, a type replaces it.
  /** @type {'keep'|'none'|'bearer'|'basic'|'oauth2'} */ let authMode = $state('none');
  let tokenUrl = $state(''); let clientId = $state(''); let clientSecret = $state(''); let scope = $state(''); let token = $state(''); let username = $state(''); let password = $state('');
  const AUTH_TYPES = /** @type {const} */ (['bearer', 'basic', 'oauth2']);
  $effect(() => {
    if (!open) return;
    const s = initial;
    name = s?.name ?? ''; description = s?.description ?? ''; url = s?.url ?? ''; enabled = s ? s.status === 'active' : true;
    events = (s?.events ?? ['*']).join('\n');
    headers = Object.entries(s?.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n');
    retryOn = Boolean(s?.retry); maxAttempts = s?.retry?.maxAttempts ?? 8; backoffBaseSec = s?.retry?.backoffBaseSec ?? 30; backoffCapSec = s?.retry?.backoffCapSec ?? 3600;
    timeoutMs = s?.timeoutMs ?? null; maxPerSecond = s?.maxPerSecond ?? 0; filter = WebhookFilter.render(s?.filter);
    authMode = s?.auth ? 'keep' : 'none'; tokenUrl = s?.auth?.tokenUrl ?? ''; clientId = s?.auth?.clientId ?? ''; clientSecret = ''; scope = s?.auth?.scope ?? ''; token = ''; username = s?.auth?.username ?? ''; password = '';
  });
  const origin = (/** @type {string} */ u) => { try { return new URL(u).origin; } catch { return ''; } };
  /** The stored credential is lost when the receiver moves to another origin unless a credential is sent along. */
  const originChanges = $derived(Boolean(initial?.auth) && authMode === 'keep' && origin(url.trim()) !== origin(initial.url));
  const parsedFilter = $derived.by(() => { const r = WebhookFilter.parse(filter); return 'error' in r ? { error: t('wh.filterInvalid', { line: r.error }) } : r; });
  const authValid = $derived(authMode === 'keep' || authMode === 'none' || (authMode === 'bearer' ? Boolean(token.trim()) : authMode === 'basic' ? Boolean(username.trim()) : Boolean(tokenUrl.trim() && clientId.trim() && clientSecret)));
  /** @returns {Record<string, unknown>|null|undefined} the credential to send: an object replaces, null clears, undefined keeps */
  function authBody() {
    if (authMode === 'keep') return undefined;
    if (authMode === 'none') return initial?.auth ? null : undefined;
    if (authMode === 'bearer') return { type: 'bearer', token: token.trim() };
    if (authMode === 'basic') return { type: 'basic', username: username.trim(), password };
    return { type: 'oauth2', tokenUrl: tokenUrl.trim(), clientId: clientId.trim(), clientSecret, ...(scope.trim() ? { scope: scope.trim() } : {}) };
  }
  const patterns = $derived([...new Set(events.split('\n').map((l) => l.trim()).filter(Boolean))]);
  const parsedHeaders = $derived.by(() => {
    /** @type {Record<string, string>} */ const out = {};
    for (const raw of headers.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const i = line.indexOf(':');
      if (i <= 0) return { error: t('wh.headersInvalid', { line }) };
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    return { value: out };
  });
  const valid = $derived(Boolean(url.trim()) && Boolean(name.trim()) && patterns.length > 0 && !parsedHeaders.error && !('error' in parsedFilter) && authValid && NumberField.valid(timeoutMs, TIMEOUT) && NumberField.valid(maxPerSecond, PER_SECOND)
    && (!retryOn || (NumberField.valid(maxAttempts, ATTEMPTS) && NumberField.valid(backoffBaseSec, BACKOFF) && NumberField.valid(backoffCapSec, BACKOFF) && Number(backoffCapSec) >= Number(backoffBaseSec))));
  function build() {
    const full = { name: name.trim(), description: description.trim(), url: url.trim(), events: patterns, headers: parsedHeaders.value ?? {}, retry: retryOn ? { maxAttempts: Number(maxAttempts), backoffBaseSec: Number(backoffBaseSec), backoffCapSec: Number(backoffCapSec) } : null, timeoutMs: NumberField.value(timeoutMs), filter: 'value' in parsedFilter ? parsedFilter.value : [], maxPerSecond: Number(maxPerSecond) };
    const auth = authBody();
    if (!initial) return { ...full, enabled, ...(auth ? { auth } : {}) };
    const before = { name: initial.name, description: initial.description, url: initial.url, events: initial.events, headers: initial.headers, retry: initial.retry, timeoutMs: initial.timeoutMs, filter: initial.filter ?? [], maxPerSecond: initial.maxPerSecond };
    /** @type {Record<string, unknown>} */ const patch = {};
    for (const k of /** @type {(keyof typeof full)[]} */ (Object.keys(full))) if (JSON.stringify(k === 'events' ? [...full.events].sort() : full[k]) !== JSON.stringify(before[k])) patch[k] = full[k];
    if (auth !== undefined) patch.auth = auth;
    return patch;
  }
  function submit() { if (valid) onsubmit(build()); }
</script>

<Dialog help={t('help.dialog.whSubscription')} {open} title={initial ? t('wh.edit') : t('wh.create')} {onclose} wide>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="field"><FieldLabel for="sf-name" help={t('help.wh.name')}>{t('wh.name')}</FieldLabel><input id="sf-name" class="input mono" bind:value={name} required pattern="[a-z0-9]+([.\-_][a-z0-9]+)*" placeholder="kargocu-a" /><span class="hint">{t('wh.nameHint')}</span></div>
    <div class="field"><FieldLabel for="sf-desc" help={t('help.wh.description')}>{t('fl.description')}</FieldLabel><input id="sf-desc" class="input" bind:value={description} maxlength="500" /></div>
    <div class="field"><FieldLabel for="sf-url" help={t('help.wh.url')}>{t('wh.url')}</FieldLabel><input id="sf-url" class="input mono" type="url" bind:value={url} required placeholder="https://api.partner.example/hooks" />{#if initial?.auth}<span class="hint {originChanges ? 'warn-text' : ''}">{t('wh.authOriginHint')}</span>{/if}</div>
    <div class="grid field-grid wide">
      <div class="field"><FieldLabel for="sf-events" help={t('help.wh.events')}>{t('wh.eventPatterns')}</FieldLabel><textarea id="sf-events" class="textarea mono" rows="4" bind:value={events} required placeholder="order.paid&#10;order.*"></textarea><span class="hint">{t('wh.patternsHint')}</span></div>
      <div class="field"><FieldLabel for="sf-headers" help={t('help.wh.headers')}>{t('wh.headers')} <span class="faint">({t('common.optional')})</span></FieldLabel><textarea id="sf-headers" class="textarea mono" rows="4" bind:value={headers} placeholder="X-Tenant: shop-1" aria-invalid={parsedHeaders.error ? 'true' : undefined}></textarea>{#if parsedHeaders.error}<span class="error">{parsedHeaders.error}</span>{:else}<span class="hint">{t('wh.headersHint')}</span>{/if}</div>
    </div>
    <div class="subhead">{t('wh.policies')}</div>
    <div class="field"><CheckField id="sf-retry-on" bind:checked={retryOn} help={t('help.wh.retry')}>{t('wh.retryPolicy')}</CheckField></div>
    {#if retryOn}
      <div class="grid field-grid narrow">
        <div class="field"><FieldLabel for="sf-attempts" help={t('help.wh.maxAttempts')}>{t('wh.maxAttempts')}</FieldLabel><NumberInput id="sf-attempts" {...ATTEMPTS} bind:value={maxAttempts} /></div>
        <div class="field"><FieldLabel for="sf-base" help={t('help.wh.backoffBase')}>{t('wh.backoffBase')}</FieldLabel><NumberInput id="sf-base" {...BACKOFF} bind:value={backoffBaseSec} /></div>
        <div class="field"><FieldLabel for="sf-cap" help={t('help.wh.backoffCap')}>{t('wh.backoffCap')}</FieldLabel><NumberInput id="sf-cap" {...BACKOFF} bind:value={backoffCapSec} invalid={Number(backoffCapSec) < Number(backoffBaseSec)} /></div>
      </div>
    {:else}<span class="hint">{t('wh.retryHint')}</span>{/if}
    <div class="grid field-grid narrow">
      <div class="field"><FieldLabel for="sf-timeout" help={t('help.wh.timeout')}>{t('wh.timeoutMs')}</FieldLabel><NumberInput id="sf-timeout" {...TIMEOUT} bind:value={timeoutMs} placeholder={t('wh.serverDefault')} /><span class="hint">{t('wh.timeoutHint')}</span></div>
      <div class="field"><FieldLabel for="sf-rate" help={t('help.wh.maxPerSecond')}>{t('wh.maxPerSecond')}</FieldLabel><NumberInput id="sf-rate" {...PER_SECOND} bind:value={maxPerSecond} /><span class="hint">{t('wh.maxPerSecondHint')}</span></div>
    </div>
    <div class="field"><FieldLabel for="sf-filter" help={t('help.wh.filter')}>{t('wh.filter')} <span class="faint">({t('common.optional')})</span></FieldLabel><textarea id="sf-filter" class="textarea mono" rows="3" bind:value={filter} placeholder="order.total eq 10&#10;status in paid,refunded" aria-invalid={'error' in parsedFilter ? 'true' : undefined}></textarea>{#if 'error' in parsedFilter}<span class="error">{parsedFilter.error}</span>{:else}<span class="hint">{t('wh.filterHint')}</span>{/if}</div>

    <div class="subhead">{t('wh.auth')}</div>
    <div class="field"><FieldLabel for="sf-auth" help={t('help.wh.authType')}>{t('common.type')}</FieldLabel>
      <select id="sf-auth" class="select" bind:value={authMode}>
        {#if initial?.auth}<option value="keep">{t('wh.auth.keep', { type: initial.auth.type })}</option>{/if}
        <option value="none">{t('wh.auth.none')}</option>
        {#each AUTH_TYPES as a (a)}<option value={a}>{t(`wh.auth.${a}`)}</option>{/each}
      </select><span class="hint">{t('wh.authHint')}</span></div>
    {#if authMode === 'bearer'}
      <div class="field"><FieldLabel for="sf-token" help={t('help.wh.token')}>{t('wh.token')}</FieldLabel><input id="sf-token" class="input mono" type="password" autocomplete="off" bind:value={token} required /></div>
    {:else if authMode === 'basic'}
      <div class="grid field-grid">
        <div class="field"><FieldLabel for="sf-user" help={t('help.wh.username')}>{t('wh.username')}</FieldLabel><input id="sf-user" class="input mono" autocomplete="off" bind:value={username} required /></div>
        <div class="field"><FieldLabel for="sf-pass" help={t('help.wh.password')}>{t('wh.password')}</FieldLabel><input id="sf-pass" class="input mono" type="password" autocomplete="new-password" bind:value={password} /></div>
      </div>
    {:else if authMode === 'oauth2'}
      <div class="grid field-grid">
        <div class="field"><FieldLabel for="sf-token-url" help={t('help.wh.tokenUrl')}>{t('wh.tokenUrl')}</FieldLabel><input id="sf-token-url" class="input mono" type="url" bind:value={tokenUrl} required placeholder="https://auth.partner.example/oauth/token" /></div>
        <div class="field"><FieldLabel for="sf-client-id" help={t('help.wh.clientId')}>{t('wh.clientId')}</FieldLabel><input id="sf-client-id" class="input mono" autocomplete="off" bind:value={clientId} required /></div>
        <div class="field"><FieldLabel for="sf-client-secret" help={t('help.wh.clientSecret')}>{t('wh.clientSecret')}</FieldLabel><input id="sf-client-secret" class="input mono" type="password" autocomplete="new-password" bind:value={clientSecret} required /></div>
        <div class="field"><FieldLabel for="sf-scope" help={t('help.wh.scope')}>{t('wh.scope')}</FieldLabel><input id="sf-scope" class="input mono" bind:value={scope} placeholder="webhooks:write" /></div>
      </div>
    {/if}
    {#if !initial}<CheckField id="sf-enabled" bind:checked={enabled} help={t('help.wh.startEnabled')}>{t('wh.startEnabled')}</CheckField>{/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('wh.create')}</button>
  {/snippet}
</Dialog>
