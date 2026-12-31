<script>
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import { FlagHistory } from '#lib/client/flag-history.js';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Time from '#lib/components/Time.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import FlagForm from './FlagForm.svelte';
  import ValueInput from './ValueInput.svelte';
  import RuleEditor from './RuleEditor.svelte';
  import VariationsEditor from './VariationsEditor.svelte';
  import { Variations } from '#lib/client/variations.js';
  import { untrack } from 'svelte';
  import { api } from '#lib/client/api.js';
  import { Resource } from '#lib/client/resource.svelte.js';
  import { Navigation } from '#lib/client/navigation.js';
  import { useSession } from '#lib/client/session.svelte.js';
  const session = useSession();
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string, id: string }} */
  let { sid, id } = $props();
  const failure = new DialogError();
  const base = $derived(`/services/${sid}/atc-flags/flags/${encodeURIComponent(id)}`);
  const res = new Resource(() => api.get(base));
  $effect(() => { res.load(); });
  /** Segment keys offered by the rule editors; one page covers every realistic deployment. */
  const segments = new Resource(() => api.get(`/services/${sid}/atc-flags/segments?limit=200`));
  $effect(() => { if (session.isAdmin) segments.load(); });
  const segmentKeys = $derived(/** @type {string[]} */ ((/** @type {any} */ (segments.data))?.items?.map((/** @type {any} */ s) => s.key) ?? []));
  const d = $derived(/** @type {any} */ (res.data));
  const f = $derived(d?.flag);
  const envNames = $derived(/** @type {string[]} */ (f ? Object.keys(f.environments) : []));
  const canEdit = $derived(session.isAdmin && f && !f.archived);
  /** Fields a panel edits and saves together; `enabled` belongs to the switch and is never part of a draft save. @param {any} s */
  const pick = (s) => ({ value: s.value, offValue: s.offValue, percentage: s.percentage, rules: s.rules, variations: s.variations ?? [] });
  /** Draft per environment, edited locally and saved as one PATCH. @type {Record<string, { version: number, value: unknown, offValue: unknown, percentage: number|null, rules: any[], variations: any[] }>} */
  let drafts = $state({});
  // Reload keeps a dirty draft as long as the live state it was based on is unchanged (same version);
  // saving one environment must not throw away unsaved edits in another.
  $effect(() => {
    if (!f) return;
    const next = { ...untrack(() => drafts) };
    for (const e of envNames) {
      const live = f.environments[e];
      const cur = next[e];
      if (!cur || cur.version !== live.version || JSON.stringify(pick(cur)) === JSON.stringify(pick(live))) next[e] = { version: live.version, ...structuredClone(/** @type {any} */ ($state.snapshot(pick(live)))) };
    }
    drafts = next;
  });
  const dirty = (/** @type {string} */ e) => Boolean(drafts[e] && f) && JSON.stringify(pick(drafts[e])) !== JSON.stringify(pick(f.environments[e]));
  const PERCENTAGE = { min: 0, max: 100 };
  /** @type {Record<string, boolean>} */ let busy = $state({});
  /** @param {string} e @param {() => Promise<unknown>} fn @param {string} ok */
  async function run(e, fn, ok) {
    busy = { ...busy, [e]: true };
    // A protected environment answers 202 with a change request instead of applying the change.
    try { const r = /** @type {any} */ (await fn()); toasts.ok(r?.change ? t('fl.chRequested', { env: r.change.env }) : ok); await res.load(); return true; } catch (err) { failure.show(err); return false; } finally { busy = { ...busy, [e]: false }; }
  }
  /** @param {string} e */
  const save = (e) => run(e, () => { const s = drafts[e]; return api.patch(`${base}/envs/${e}`, { value: s.value, offValue: s.offValue, percentage: s.percentage, rules: s.rules, variations: s.variations }); }, t('fl.saved', { env: e }));
  /** A draft is saveable when its numbers are filled in, its rule ids are unique and its variations pass the shared check. @param {string} e */
  const invalid = (e) => { const s = drafts[e]; return !NumberField.valid(s.percentage, PERCENTAGE)
    || !Variations.numbersOk(f.kind, [s.value, s.offValue, ...s.rules.map((/** @type {any} */ r) => r.value), ...s.variations.map((/** @type {any} */ v) => v.value)])
    || s.rules.some((/** @type {any} */ r, /** @type {number} */ i) => s.rules.findIndex((/** @type {any} */ x) => x.id === r.id) !== i) || Variations.check(s.variations) !== null; };
  /** @param {string} e @param {boolean} next */
  const toggle = (e, next) => run(e, () => api.patch(`${base}/envs/${e}`, { enabled: next }), t(next ? 'fl.enabledIn' : 'fl.disabledIn', { key: id, env: e }));
  /** @param {string} from @param {string} to */
  const copy = (from, to) => run(to, () => api.post(`${base}/envs/${from}/copy`, { to }), t('fl.copied', { from, to }));
  /** A switch or a copy waiting for its confirmation. @type {{ env: string, next: boolean }|null} */ let switching = $state(null);
  /** @type {{ from: string, to: string }|null} */ let copying = $state(null);
  async function applySwitch() {
    const s = switching;
    if (!s) return;
    switching = null;
    await toggle(s.env, s.next);
  }
  async function applyCopy() {
    const c = copying;
    if (!c) return;
    copying = null;
    await copy(c.from, c.to);
  }
  let editOpen = $state(false);
  /** @type {'delete'|'archive'|'reshuffle'|null} */ let confirm = $state(null);
  /** @param {object} patch @param {string} ok */
  async function patchFlag(patch, ok) { if (!Object.keys(patch).length) { toasts.info(t('common.noChanges')); editOpen = false; return; } if (await run('flag', () => api.patch(base, patch), ok)) { editOpen = false; confirm = null; } }

  // Evaluate tester
  let evEnv = $state('');
  let evUser = $state('');
  let evEmail = $state('');
  let evAttrs = $state('');
  /** @type {any} */ let evResult = $state(null);
  let evBusy = $state(false);
  $effect(() => { if (!evEnv && envNames.length) evEnv = envNames.includes('prod') ? 'prod' : envNames[0]; });
  async function evaluate() {
    evBusy = true;
    try {
      /** @type {Record<string, string>} */ const attrs = {};
      for (const line of evAttrs.split('\n')) { const i = line.indexOf('='); if (i > 0) attrs[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
      const context = { ...(evUser.trim() ? { userId: evUser.trim() } : {}), ...(evEmail.trim() ? { email: evEmail.trim() } : {}), ...(Object.keys(attrs).length ? { attrs } : {}) };
      evResult = await api.post(`/services/${sid}/atc-flags/evaluate`, { env: evEnv, context, keys: [id] });
    } catch (e) { failure.show(e); } finally { evBusy = false; }
  }
  const REASON_TONE = /** @type {Record<string, string>} */ ({ rule: 'success', rollout: 'success', default: 'success', variation: 'success', disabled: 'disabled', prerequisite: 'disabled', excluded: 'expired', missing: 'failure' });
  /** @param {any} h */
  const diff = (h) => { if (!h.before || !h.after) return ''; const keys = Object.keys(h.after).filter((k) => JSON.stringify(h.after[k]) !== JSON.stringify(h.before[k]) && k !== 'from'); return keys.join(', '); };
</script>

<Page help={t('help.page.flag')} docs={sid} title={f ? f.key : t('fl.flag')} back="/atc-flags/{sid}">
  {#snippet actions()}
    {#if f && session.isAdmin}
      <button class="btn" onclick={() => { editOpen = true; }} disabled={busy.flag}><Icon name="settings" size={16} /><span class="hide-m"> {t('fl.edit')}</span></button>
      {#if f.archived}<button class="btn primary" onclick={() => patchFlag({ archived: false }, t('fl.unarchived'))} disabled={busy.flag}><Icon name="unlock" size={16} /><span class="hide-m"> {t('fl.unarchive')}</span></button>
      {:else}<button class="btn" onclick={() => { confirm = 'archive'; }} disabled={busy.flag}><Icon name="lock" size={16} /><span class="hide-m"> {t('fl.archive')}</span></button>{/if}
      <button class="btn danger" onclick={() => { confirm = 'delete'; }} disabled={busy.flag} aria-label={t('common.delete')}><Icon name="trash" size={16} /><span class="menu-only">{t('common.delete')}</span></button>
    {/if}
    <RefreshButton onclick={() => res.load()} />
  {/snippet}
  {#if res.error}<ErrorBox error={res.error} onretry={() => res.load()} boxed />
  {:else if !f}<Skeleton rows={10} />
  {:else}
    <div class="stack">
      <div class="card"><div class="card-body">
        <div class="row wrap toolbar near"><span class="badge plain">{f.kind}</span>{#if f.archived}<StatusBadge status="disabled" label={t('fl.archived')} />{/if}{#if f.stale}<StatusBadge status="stale" />{/if}{#each f.tags as tg (tg)}<span class="badge plain">{tg}</span>{/each}</div>
        {#if f.description}<p class="lead near">{f.description}</p>{/if}
        {#if f.stale}<p class="small muted lead near">{t('fl.staleHint')}</p>{/if}
        <p class="small lead near"><span class="muted">{t('fl.prerequisites')}:</span> {#if f.prerequisites.length}<span class="row wrap prerequisites">{#each f.prerequisites as p (p.flagKey)}<a class="badge plain mono" href="/atc-flags/{sid}/flags/{encodeURIComponent(p.flagKey)}">{p.flagKey}{#if p.variation} = {p.variation}{/if}</a>{/each}</span>{:else}<span class="faint">{t('fl.noPrereqs')}</span>{/if}</p>
        <p class="xs faint">{t('sl.createdBy')} <span class="mono">{f.createdBy}</span> · <Time value={f.createdAt} mode="absolute" /> · {t('common.updated')} <Time value={f.updatedAt} />{#if session.isAdmin && !f.archived} · <button class="linkish" onclick={() => { confirm = 'reshuffle'; }}>{t('fl.reshuffle')}</button>{/if}</p>
      </div></div>

      <div class="grid field-grid half spaced">
        {#each envNames as e (e)}
          {const s = $derived(drafts[e])}
          {const live = $derived(f.environments[e])}
          {#if s}
            <Panel title={e} bodyClass="stack">
              {#snippet aside()}
                <span class="xs faint mono">v{live.version}</span>
                <Switch checked={live.enabled} disabled={!canEdit} busy={busy[e]} label="{e} {t('fl.enabledShort')}" onchange={(next) => { switching = { env: e, next }; }} />
              {/snippet}
              <div class="grid field-grid mini">
                <div class="field"><FieldLabel for="{e}-value" help={t('help.fl.value')}>{t('fl.value')}</FieldLabel><ValueInput id="{e}-value" kind={f.kind} value={s.value} disabled={!canEdit} onchange={(v) => { drafts[e].value = v; }} /></div>
                <div class="field"><FieldLabel for="{e}-off" help={t('help.fl.offValue')}>{t('fl.offValue')}</FieldLabel><ValueInput id="{e}-off" kind={f.kind} value={s.offValue} disabled={!canEdit} onchange={(v) => { drafts[e].offValue = v; }} /></div>
              </div>
              <div class="field"><FieldLabel for="{e}-pct" help={t('help.fl.percentage')}>{t('fl.percentage')}: <strong>{NumberField.value(s.percentage) ?? '–'}%</strong></FieldLabel>
                <div class="row"><input class="slider" id="{e}-pct" type="range" min="0" max="100" step="1" bind:value={s.percentage} disabled={!canEdit} /><NumberInput id="{e}-pct-n" class="percent" {...PERCENTAGE} bind:value={s.percentage} disabled={!canEdit} aria-label={t('fl.percentage')} /><HelpTip text={t('help.fl.percentageNumber')} for="{e}-pct-n" /></div>
                <span class="hint">{t('fl.percentageHint')}</span></div>
              <div class="field"><span class="small group-label">{t('fl.rules')}<HelpTip text={t('help.fl.rules')} /></span><RuleEditor idPrefix="{e}-r" kind={f.kind} rules={s.rules} disabled={!canEdit} defaultValue={s.value} segments={segmentKeys} onchange={(rules) => { drafts[e].rules = rules; }} /></div>
              {#if f.kind !== 'boolean'}<div class="field"><span class="small group-label">{t('fl.variations')}<HelpTip text={t('help.fl.variations')} /></span><VariationsEditor idPrefix={e} kind={f.kind} variations={s.variations} disabled={!canEdit} defaultValue={s.value} onchange={(variations) => { drafts[e].variations = variations; }} /></div>{/if}
              {#if canEdit}
                <div class="row wrap">
                  <button class="btn primary" onclick={() => save(e)} disabled={busy[e] || !dirty(e) || invalid(e)}><Icon name="check" size={14} /> {t('common.save')}</button>
                  {#if dirty(e)}<button class="btn ghost" onclick={() => { drafts[e] = { version: live.version, ...structuredClone(/** @type {any} */ ($state.snapshot(pick(live)))) }; }}>{t('fl.discard')}</button>{/if}
                  <span class="grow"></span>
                  {#if envNames.length > 1}<select id="{e}-copy" class="select fit" aria-label={t('fl.copyTo')} disabled={busy[e]} onchange={(ev) => { const to = /** @type {HTMLSelectElement} */ (ev.currentTarget).value; if (to) copying = { from: e, to }; /** @type {HTMLSelectElement} */ (ev.currentTarget).value = ''; }}><option value="">{t('fl.copyTo')}…</option>{#each envNames.filter((x) => x !== e) as x (x)}<option value={x}>{x}</option>{/each}</select><HelpTip text={t('help.fl.copyTo')} for="{e}-copy" />{/if}
                </div>
              {/if}
              <p class="xs faint">{t('common.updated')} <Time value={live.updatedAt} /> · <span class="mono">{live.updatedBy}</span></p>
            </Panel>
          {/if}
        {/each}
      </div>

      <div class="grid field-grid half spaced">
        <Panel title={t('fl.evaluate')} bodyClass="stack">
          <p class="small muted">{t('fl.evaluateDesc')}</p>
          <div class="grid field-grid tiny snug">
            <div class="field"><FieldLabel for="ev-env" help={t('help.fl.evalEnv')}>{t('fl.environment')}</FieldLabel><select id="ev-env" class="select" bind:value={evEnv}>{#each envNames as e (e)}<option value={e}>{e}</option>{/each}</select></div>
            <div class="field"><FieldLabel for="ev-user" help={t('help.fl.evalUser')}>{t('fl.userId')}</FieldLabel><input id="ev-user" class="input mono" bind:value={evUser} placeholder="u_1001" /></div>
            <div class="field"><FieldLabel for="ev-email" help={t('help.fl.evalEmail')}>{t('common.email')}</FieldLabel><input id="ev-email" class="input mono" bind:value={evEmail} placeholder="ada@example.com" /></div>
          </div>
          <div class="field"><FieldLabel for="ev-attrs" help={t('help.fl.evalAttrs')}>{t('fl.attrs')} <span class="faint">(key=value)</span></FieldLabel><textarea id="ev-attrs" class="textarea mono" rows="2" bind:value={evAttrs} placeholder="plan=pro"></textarea></div>
          <div><button class="btn primary" onclick={evaluate} disabled={evBusy || !evEnv}><Icon name="check" size={14} /> {t('fl.evaluate')}</button></div>
          {#if evResult}
            {const r = $derived(evResult.flags[id])}
            <div class="row wrap"><StatusBadge status={REASON_TONE[r.reason] ?? ''} label={t(`fl.reason.${r.reason}`)} />{#if r.ruleId}<code>{r.ruleId}</code>{/if}{#if r.variation}<code>{t('fl.variation')}: {r.variation}</code>{/if}<span class="xs faint">v{evResult.version}</span></div>
            <pre class="result">{JSON.stringify(r.value, null, 2)}</pre>
          {/if}
        </Panel>
        <Panel title={t('history.title')} flush>
          {#if !d.history.length}<Empty icon="history" title={t('common.noHistory')} />{:else}
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('common.at')}</th><th>{t('audit.action')}</th><th>{t('fl.environment')}</th><th class="hide-m">{t('audit.actor')}</th><th class="hide-m">{t('fl.changed')}</th></tr></thead>
            <tbody>{#each d.history as h (h.seq)}<tr><td class="nowrap"><Time value={h.at} /></td><td>{#if FlagHistory.key(h.action)}{t(FlagHistory.key(h.action) ?? '')}{:else}<code>{h.action}</code>{/if}</td><td>{h.env ?? '–'}</td><td class="mono small hide-m">{h.actor}</td><td class="xs faint hide-m truncate cap-s">{diff(h)}</td></tr>{/each}</tbody>
          </table></div>{/if}
        </Panel>
      </div>
    </div>
  {/if}
</Page>

<FlagForm {failure} open={editOpen} initial={f} busy={busy.flag} onsubmit={(body) => patchFlag(body, t('fl.updated'))} onclose={() => { editOpen = false; }} />
<Confirm {failure} open={switching !== null} title={t(switching?.next ? 'fl.switchOn' : 'fl.switchOff')} message={t(switching?.next ? 'fl.switchOnDesc' : 'fl.switchOffDesc', { key: id, env: switching?.env ?? '' })} irreversible={false} danger={!switching?.next} confirmLabel={t(switching?.next ? 'fl.switchOn' : 'fl.switchOff')} onconfirm={applySwitch} oncancel={() => { switching = null; }} />
<Confirm {failure} open={copying !== null} title={t('fl.copyTitle')} message={t('fl.copyDesc', { key: id, from: copying?.from ?? '', to: copying?.to ?? '' })} danger irreversible={false} confirmLabel={t('fl.copyTitle')} onconfirm={applyCopy} oncancel={() => { copying = null; }} />
<Confirm {failure} open={confirm === 'archive'} title={t('fl.archive')} message={t('fl.archiveDesc')} confirmLabel={t('fl.archive')} busy={busy.flag} onconfirm={() => patchFlag({ archived: true }, t('fl.archived'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'reshuffle'} title={t('fl.reshuffle')} message={t('fl.reshuffleDesc')} confirmLabel={t('fl.reshuffle')} busy={busy.flag} onconfirm={() => patchFlag({ reshuffle: true }, t('fl.reshuffled'))} oncancel={() => { confirm = null; }} />
<Confirm {failure} open={confirm === 'delete'} title={t('fl.delete')} message={t('fl.deleteDesc')} danger typeWord={f?.key} confirmLabel={t('common.delete')} busy={busy.flag} onconfirm={() => run('flag', async () => { const r = /** @type {any} */ (await api.delete(base)); if (r?.change) { confirm = null; return r; } Navigation.follow(`/atc-flags/${sid}`); }, t('fl.deleted'))} oncancel={() => { confirm = null; }} />

<style>
  .linkish { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font: inherit; }
  .linkish:hover { text-decoration: underline; }
  .prerequisites { display: inline-flex; gap: 4px; vertical-align: middle; }
  .slider { flex: 1; }
  .row > :global(input.percent) { width: 72px; }
</style>
