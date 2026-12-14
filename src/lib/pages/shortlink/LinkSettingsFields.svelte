<script>
  /**
   * The link settings shared by the create, edit and batch dialogs (everything but the URL and the code):
   * expiry, click limit, tags, note, redirect kind, UTM, targets, domain, password, interstitial, click
   * webhook and dedupe. State and body building live in `LinkSettings`; this renders them. The domain is
   * picked from the hosts the service itself reports in `/v1/info`; an empty choice is the main host.
   */
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import TargetsEditor from './TargetsEditor.svelte';
  import { LinkSettings } from '#lib/client/link-settings.js';
  import { api } from '#lib/client/api.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ v: import('#lib/client/link-settings.js').LinkSettingsState, sid: string, p: string, initial?: any, dateError?: string }} */
  let { v = $bindable(), sid, p, initial = null, dateError = '' } = $props();
  /** @type {string[]} */ let hosts = $state([]);
  $effect(() => {
    api.get(`/services/${sid}/atc-shortlink/info`).then((r) => { hosts = /** @type {any} */ (r).hosts ?? []; }).catch(() => { hosts = []; });
  });
  const main = $derived(hosts[0] ?? '');
  const others = $derived([...new Set([...hosts.slice(1), ...(initial?.domain ? [initial.domain] : [])])]);
  const problem = $derived(LinkSettings.problems(v));
</script>

<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px">
  <div class="field"><FieldLabel for="{p}-exp" help={t('help.sl.expires')}>{t('sl.expiresAt')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="{p}-exp" class="input" type="datetime-local" bind:value={v.expires} aria-invalid={dateError ? 'true' : undefined} />{#if dateError}<span class="error">{dateError}</span>{/if}</div>
  <div class="field"><FieldLabel for="{p}-max" help={t('help.sl.maxClicks')}>{t('sl.maxClicks')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="{p}-max" class="input" type="number" min="1" step="1" bind:value={v.maxClicks} /></div>
</div>
<div class="field"><FieldLabel for="{p}-tags" help={t('help.sl.tags')}>{t('sl.tags')} <span class="faint">({t('sl.tagsHint')})</span></FieldLabel><input id="{p}-tags" class="input" bind:value={v.tags} placeholder="poster, 2026" /></div>
<div class="field"><FieldLabel for="{p}-note" help={t('help.sl.note')}>{t('sl.note')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="{p}-note" class="input" bind:value={v.note} maxlength="500" /></div>
<label class="row small" style="gap:10px;cursor:pointer"><input id="{p}-permanent" type="checkbox" bind:checked={v.permanent} /> <span>{t('sl.permanent')}<HelpTip text={t('help.sl.permanent')} for="{p}-permanent" /><br><span class="faint xs">{t('sl.permanentHint')}</span></span></label>

<h3 class="subhead" style="margin:8px 0 0">{t('sl.utm')}</h3>
<div class="field">
  <span class="small" style="font-weight:550;color:var(--text-2)">{t('sl.utmMode')}<HelpTip text={t('help.sl.utmMode')} /></span>
  <div class="seg" role="group" aria-label={t('sl.utmMode')}>{#each ['passthrough', 'strip', 'fixed'] as m (m)}<button type="button" aria-pressed={v.utm === m} onclick={() => { v.utm = m; }}>{t(`sl.utm.${m}`)}</button>{/each}</div>
  <span class="hint">{t(`sl.utmHint.${v.utm}`)}</span>
</div>
{#if v.utm === 'fixed'}
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
    {#each LinkSettings.UTM_KEYS as k (k)}<div class="field"><FieldLabel for="{p}-{k}" help={t('help.sl.utmParam', { k })}>{k}</FieldLabel><input id="{p}-{k}" class="input mono" bind:value={v.utmParams[k]} maxlength="200" /></div>{/each}
  </div>
  {#if problem.utm}<span class="error small">{t('sl.utmFixedNeeds')}</span>{/if}
{/if}

<h3 class="subhead" style="margin:8px 0 0">{t('sl.targets')}<HelpTip text={t('help.sl.targets')} /></h3>
<TargetsEditor bind:rows={v.targets} idPrefix={p} />

<h3 class="subhead" style="margin:8px 0 0">{t('sl.access')}</h3>
<div class="field">
  <FieldLabel for="{p}-domain" help={t('help.sl.domain')}>{t('sl.domain')}</FieldLabel>
  <select id="{p}-domain" class="select mono" bind:value={v.domain}>
    <option value="">{main ? `${main} (${t('sl.domainMain')})` : t('sl.domainMain')}</option>
    {#each others as h (h)}<option value={h}>{h}</option>{/each}
  </select>
  <span class="hint">{t('sl.domainHint')}</span>
  {#if initial && v.domain.trim() !== (initial.domain ?? '')}<span class="small warn-text">{t('sl.domainChangeWarn')}</span>{/if}
</div>
<div class="field">
  {#if initial?.passwordProtected}
    <span class="small" style="font-weight:550;color:var(--text-2)">{t('sl.password')}<HelpTip text={t('help.sl.passwordMode')} /></span>
    <div class="seg" role="group" aria-label={t('sl.password')}>{#each ['keep', 'set', 'remove'] as m (m)}<button type="button" aria-pressed={v.passwordMode === m} onclick={() => { v.passwordMode = m; if (m !== 'set') v.password = ''; }}>{t(`sl.password.${m}`)}</button>{/each}</div>
    {#if v.passwordMode === 'remove'}<span class="small warn-text">{t('sl.passwordRemoveWarn')}</span>{:else if v.passwordMode === 'keep'}<span class="hint">{t('sl.passwordKeep')}</span>{/if}
  {/if}
  {#if v.passwordMode === 'set'}
    <FieldLabel for="{p}-password" help={t('help.sl.password')}>{initial?.passwordProtected ? t('sl.passwordNew') : t('sl.password')} <span class="faint">({initial?.passwordProtected ? t('sl.passwordSetHint') : t('common.optional')})</span></FieldLabel>
    <input id="{p}-password" class="input" type="password" autocomplete="new-password" bind:value={v.password} minlength="4" maxlength="200" aria-invalid={problem.password ? 'true' : undefined} />
    {#if problem.password}<span class="error">{t('sl.passwordBad')}</span>{:else}<span class="hint">{t('sl.passwordHint')}</span>{/if}
  {/if}
</div>
<div class="row" style="gap:10px"><Switch checked={v.interstitial} onchange={(on) => { v.interstitial = on; }} label={t('sl.interstitial')} /><span class="small">{t('sl.interstitial')}<HelpTip text={t('help.sl.interstitial')} /></span></div>
<span class="xs faint" style="margin-top:-8px">{t('sl.interstitialHint')}</span>

<h3 class="subhead" style="margin:8px 0 0">{t('sl.webhook')}</h3>
<div class="field"><FieldLabel for="{p}-webhook" help={t('help.sl.webhookUrl')}>{t('sl.webhookUrl')} <span class="faint">({t('common.optional')})</span></FieldLabel><input id="{p}-webhook" class="input" type="url" placeholder="https://hooks.example.com/clicks" bind:value={v.webhookUrl} maxlength="2048" aria-invalid={problem.webhook ? 'true' : undefined} />{#if problem.webhook}<span class="error">{t('sl.webhookBad')}</span>{:else}<span class="hint">{t('sl.webhookHint')}</span>{/if}</div>

{#if !initial}
  <div class="row" style="gap:10px"><Switch checked={v.dedupe} onchange={(on) => { v.dedupe = on; }} label={t('sl.dedupe')} /><span class="small">{t('sl.dedupe')}<HelpTip text={t('help.sl.dedupe')} /></span></div>
  <span class="xs faint" style="margin-top:-8px">{t('sl.dedupeHint')}</span>
{/if}
