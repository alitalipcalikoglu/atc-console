<script>
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Create/edit dialog body shared by the list and detail pages. Emits a plain create/patch object:
   * a create carries every field; an edit carries only what changed, so saving a note never re-checks
   * the targets or touches the domain. The password is write-only: an edit offers keep, set or remove.
   */
  import Dialog from '#lib/components/Dialog.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import TargetsEditor from './TargetsEditor.svelte';
  import { LinkTargets } from '#lib/client/link-targets.js';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t } from '#lib/client/i18n.svelte.js';
  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'];
  /** @type {{ open: boolean, sid: string, title: string, submitLabel: string, initial?: any, busy?: boolean, onsubmit: (body: any) => void, onclose: () => void }} */
  let { open, sid, title, submitLabel, initial = null, busy = false, onsubmit, onclose } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let url = $state('');
  let slug = $state('');
  let tags = $state('');
  let note = $state('');
  let expires = $state('');
  let maxClicks = $state('');
  let permanent = $state(false);
  let dateError = $state('');
  let utm = $state('passthrough');
  /** @type {Record<string, string>} */ let utmParams = $state({});
  /** @type {import('#lib/client/link-targets.js').TargetRow[]} */ let targets = $state([]);
  let domain = $state('');
  let interstitial = $state(false);
  let webhookUrl = $state('');
  /** 'keep' leaves the stored password, 'set' sends `password`, 'remove' sends null (edit only). */
  let passwordMode = $state('keep');
  let password = $state('');
  let dedupe = $state(false);
  /** @type {string[]} */ let hosts = $state([]);
  $effect(() => {
    if (!open) return;
    url = initial?.url ?? ''; slug = initial?.code ?? ''; tags = (initial?.tags ?? []).join(', '); note = initial?.note ?? '';
    expires = Fmt.localInput(initial?.expiresAt ?? null); maxClicks = initial?.maxClicks == null ? '' : String(initial.maxClicks); permanent = initial?.permanent ?? false; dateError = '';
    utm = initial?.utm ?? 'passthrough'; utmParams = { ...(initial?.utmParams ?? {}) }; targets = LinkTargets.fromApi(initial?.targets);
    domain = initial?.domain ?? ''; interstitial = initial?.interstitial ?? false; webhookUrl = initial?.webhookUrl ?? '';
    passwordMode = initial?.passwordProtected ? 'keep' : 'set'; password = ''; dedupe = false;
    // Hosts already in use are the suggestions for the domain; the service decides which hosts are allowed.
    api.get(`/services/${sid}/atc-shortlink/stats?days=30`).then((r) => { hosts = [...new Set([...(/** @type {any} */ (r).byDomain ?? []).map((/** @type {any} */ d) => d.domain), ...(initial?.domain ? [initial.domain] : [])])]; }).catch(() => { hosts = initial?.domain ? [initial.domain] : []; });
  });
  const targetProblem = $derived(LinkTargets.check(targets));
  const fixedParams = $derived(UTM_KEYS.filter((k) => utmParams[k]?.trim()));
  const utmProblem = $derived(utm === 'fixed' && !fixedParams.length);
  const passwordNeeded = $derived(passwordMode === 'set' && password !== '');
  const passwordBad = $derived(passwordNeeded && (password.length < 4 || password.length > 200));
  const webhookBad = $derived(webhookUrl.trim() !== '' && !/^https:\/\/\S+$/i.test(webhookUrl.trim()));
  const valid = $derived(url.trim() !== '' && !targetProblem && !utmProblem && !passwordBad && !webhookBad);
  /** @param {unknown} a @param {unknown} b */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function submit() {
    /** @type {Record<string, unknown>} */
    const body = { url: url.trim(), permanent, tags: tags.split(',').map((s) => s.trim()).filter(Boolean), note: note.trim() || null };
    if (expires) {
      const ts = new Date(expires).getTime();
      if (Number.isNaN(ts)) { dateError = t('sl.invalidDate'); return; }
      body.expiresAt = new Date(ts).toISOString();
    } else body.expiresAt = null;
    body.maxClicks = maxClicks.trim() ? Number(maxClicks) : null;
    if (!initial && slug.trim()) body.slug = slug.trim();
    const params = utm === 'fixed' ? Object.fromEntries(fixedParams.map((k) => [k, utmParams[k].trim()])) : null;
    const api_targets = LinkTargets.toApi(targets);
    const next = { utm, utmParams: params, targets: api_targets.length ? api_targets : null, domain: domain.trim() || null, interstitial, webhookUrl: webhookUrl.trim() || null };
    if (!initial) {
      // A create names only what departs from the defaults.
      if (utm !== 'passthrough') { body.utm = utm; body.utmParams = params; }
      if (api_targets.length) body.targets = api_targets;
      if (next.domain) body.domain = next.domain;
      if (interstitial) body.interstitial = true;
      if (next.webhookUrl) body.webhookUrl = next.webhookUrl;
      if (passwordNeeded) body.password = password;
      if (dedupe) body.dedupe = true;
    } else {
      if (next.utm !== (initial.utm ?? 'passthrough') || !same(next.utmParams, initial.utmParams ?? null)) { body.utm = next.utm; body.utmParams = next.utmParams; }
      // Compare in the editor's own normal form: the service may store a single criterion as a one-item list.
      const before = LinkTargets.toApi(LinkTargets.fromApi(initial.targets));
      if (!same(api_targets, before)) body.targets = next.targets;
      if (next.domain !== (initial.domain ?? null)) body.domain = next.domain;
      if (next.interstitial !== initial.interstitial) body.interstitial = next.interstitial;
      if (next.webhookUrl !== (initial.webhookUrl ?? null)) body.webhookUrl = next.webhookUrl;
      if (passwordMode === 'remove') body.password = null;
      else if (passwordNeeded) body.password = password;
    }
    onsubmit(body);
  }
</script>

<Dialog help={t('help.dialog.slLink')} {open} {title} {onclose} wide>
  {#if !initial}<p class="small muted" style="margin-bottom:12px">{t('sl.createDesc')}</p>{/if}
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
    <div class="field"><FieldLabel for="lf-url" help={t('help.sl.url')}>{t('sl.url')}</FieldLabel><input id="lf-url" class="input" type="url" placeholder="https://" bind:value={url} required /></div>
    {#if !initial}<div class="field"><FieldLabel for="lf-slug" help={t('help.sl.slug')}>{t('sl.slug')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-slug" class="input mono" bind:value={slug} pattern={'[A-Za-z0-9][A-Za-z0-9_\\-]{2,63}'} /><span class="hint">{t('sl.slugHint')}</span></div>{/if}
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px">
      <div class="field"><FieldLabel for="lf-exp" help={t('help.sl.expires')}>{t('sl.expiresAt')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-exp" class="input" type="datetime-local" bind:value={expires} aria-invalid={dateError ? 'true' : undefined} />{#if dateError}<span class="error">{dateError}</span>{/if}</div>
      <div class="field"><FieldLabel for="lf-max" help={t('help.sl.maxClicks')}>{t('sl.maxClicks')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-max" class="input" type="number" min="1" step="1" bind:value={maxClicks} /></div>
    </div>
    <div class="field"><FieldLabel for="lf-tags" help={t('help.sl.tags')}>{t('sl.tags')} <span class="faint">({t('sl.tagsHint')})</span></FieldLabel><input id="lf-tags" class="input" bind:value={tags} placeholder="poster, 2026" /></div>
    <div class="field"><FieldLabel for="lf-note" help={t('help.sl.note')}>{t('sl.note')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-note" class="input" bind:value={note} maxlength="500" /></div>
    <label class="row small" style="gap:10px;cursor:pointer"><input id="lf-permanent" type="checkbox" bind:checked={permanent} /> <span>{t('sl.permanent')}<HelpTip text={t('help.sl.permanent')} for="lf-permanent" /><br><span class="faint xs">{t('sl.permanentHint')}</span></span></label>

    <h3 class="subhead" style="margin:8px 0 0">{t('sl.utm')}</h3>
    <div class="field">
      <span class="small" style="font-weight:550;color:var(--text-2)">{t('sl.utmMode')}<HelpTip text={t('help.sl.utmMode')} /></span>
      <div class="seg" role="group" aria-label={t('sl.utmMode')}>{#each ['passthrough', 'strip', 'fixed'] as m (m)}<button type="button" aria-pressed={utm === m} onclick={() => { utm = m; }}>{t(`sl.utm.${m}`)}</button>{/each}</div>
      <span class="hint">{t(`sl.utmHint.${utm}`)}</span>
    </div>
    {#if utm === 'fixed'}
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
        {#each UTM_KEYS as k (k)}<div class="field"><FieldLabel for="lf-{k}" help={t('help.sl.utmParam', { k })}>{k}</FieldLabel><input id="lf-{k}" class="input mono" bind:value={utmParams[k]} maxlength="200" /></div>{/each}
      </div>
      {#if utmProblem}<span class="error small">{t('sl.utmFixedNeeds')}</span>{/if}
    {/if}

    <h3 class="subhead" style="margin:8px 0 0">{t('sl.targets')}<HelpTip text={t('help.sl.targets')} /></h3>
    <TargetsEditor bind:rows={targets} idPrefix="lf" />

    <h3 class="subhead" style="margin:8px 0 0">{t('sl.access')}</h3>
    <div class="field">
      <FieldLabel for="lf-domain" help={t('help.sl.domain')}>{t('sl.domain')} <span class="faint">({t('sl.domainMain')})</span></FieldLabel>
      <input id="lf-domain" class="input mono" list="lf-hosts" bind:value={domain} placeholder="go.example.com" maxlength="253" autocomplete="off" />
      <datalist id="lf-hosts">{#each hosts as h (h)}<option value={h}></option>{/each}</datalist>
      <span class="hint">{t('sl.domainHint')}</span>
      {#if initial && domain.trim() !== (initial.domain ?? '')}<span class="small warn-text">{t('sl.domainChangeWarn')}</span>{/if}
    </div>
    <div class="field">
      {#if initial?.passwordProtected}
        <span class="small" style="font-weight:550;color:var(--text-2)">{t('sl.password')}<HelpTip text={t('help.sl.passwordMode')} /></span>
        <div class="seg" role="group" aria-label={t('sl.password')}>{#each ['keep', 'set', 'remove'] as m (m)}<button type="button" aria-pressed={passwordMode === m} onclick={() => { passwordMode = m; if (m !== 'set') password = ''; }}>{t(`sl.password.${m}`)}</button>{/each}</div>
        {#if passwordMode === 'remove'}<span class="small warn-text">{t('sl.passwordRemoveWarn')}</span>{:else if passwordMode === 'keep'}<span class="hint">{t('sl.passwordKeep')}</span>{/if}
      {/if}
      {#if passwordMode === 'set'}
        <FieldLabel for="lf-password" help={t('help.sl.password')}>{initial?.passwordProtected ? t('sl.passwordNew') : t('sl.password')} <span class="faint">({initial?.passwordProtected ? t('sl.passwordSetHint') : t('common.optional')})</span></FieldLabel>
        <input id="lf-password" class="input" type="password" autocomplete="new-password" bind:value={password} minlength="4" maxlength="200" aria-invalid={passwordBad ? 'true' : undefined} />
        {#if passwordBad}<span class="error">{t('sl.passwordBad')}</span>{:else}<span class="hint">{t('sl.passwordHint')}</span>{/if}
      {/if}
    </div>
    <div class="row" style="gap:10px"><Switch checked={interstitial} onchange={(v) => { interstitial = v; }} label={t('sl.interstitial')} /><span class="small">{t('sl.interstitial')}<HelpTip text={t('help.sl.interstitial')} /></span></div>
    <span class="xs faint" style="margin-top:-8px">{t('sl.interstitialHint')}</span>

    <h3 class="subhead" style="margin:8px 0 0">{t('sl.webhook')}</h3>
    <div class="field"><FieldLabel for="lf-webhook" help={t('help.sl.webhookUrl')}>{t('sl.webhookUrl')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="lf-webhook" class="input" type="url" placeholder="https://hooks.example.com/clicks" bind:value={webhookUrl} maxlength="2048" aria-invalid={webhookBad ? 'true' : undefined} />{#if webhookBad}<span class="error">{t('sl.webhookBad')}</span>{:else}<span class="hint">{t('sl.webhookHint')}</span>{/if}</div>

    {#if !initial}
      <div class="row" style="gap:10px"><Switch checked={dedupe} onchange={(v) => { dedupe = v; }} label={t('sl.dedupe')} /><span class="small">{t('sl.dedupe')}<HelpTip text={t('help.sl.dedupe')} /></span></div>
      <span class="xs faint" style="margin-top:-8px">{t('sl.dedupeHint')}</span>
    {/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button>
    <button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{submitLabel}</button>
  {/snippet}
</Dialog>
