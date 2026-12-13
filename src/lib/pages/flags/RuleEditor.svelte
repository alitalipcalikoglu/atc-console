<script>
  /**
   * Ordered targeting rules for one environment, or (`valueless`) the membership rules of a segment.
   * Lists are edited as comma-separated text, attributes as `name: a, b` lines; ids are derived from
   * names when empty. A flag rule may name a segment instead of, or on top of, its match fields.
   */
  import Icon from '#lib/components/Icon.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import ValueInput from './ValueInput.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @typedef {{ id: string, name?: string, match?: { userIds?: string[], emails?: string[], attrs?: Record<string, string[]> }, segment?: string, value?: unknown }} Rule */
  /** @type {{ kind?: 'boolean'|'string'|'number'|'json', rules: Rule[], onchange: (rules: Rule[]) => void, disabled?: boolean, defaultValue?: unknown, segments?: string[], valueless?: boolean, idPrefix?: string }} */
  let { kind = 'boolean', rules, onchange, disabled = false, defaultValue = null, segments = [], valueless = false, idPrefix = 'r' } = $props();
  const list = (/** @type {string[]|undefined} */ a) => (a ?? []).join(', ');
  const parse = (/** @type {string} */ s) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const attrsText = (/** @type {Record<string, string[]>|undefined} */ a) => Object.entries(a ?? {}).map(([k, v]) => `${k}: ${v.join(', ')}`).join('\n');
  /** @param {string} s */
  function parseAttrs(s) {
    /** @type {Record<string, string[]>} */ const out = {};
    for (const line of s.split('\n')) { const i = line.indexOf(':'); if (i > 0) { const k = line.slice(0, i).trim(); const v = parse(line.slice(i + 1)); if (k && v.length) out[k] = v; } }
    return out;
  }
  /** @param {number} i @param {Partial<Rule>} patch */
  function update(i, patch) { onchange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r))); }
  /** An empty match is dropped when the rule targets a segment (the service rejects `match: {}`); otherwise it stays so the operator sees the rule needs something. @param {number} i @param {Partial<NonNullable<Rule['match']>>} patch */
  function updateMatch(i, patch) {
    const r = rules[i];
    const m = { ...(r.match ?? {}), ...patch };
    for (const k of /** @type {const} */ (['userIds', 'emails'])) if (!m[k]?.length) delete m[k];
    if (m.attrs && !Object.keys(m.attrs).length) delete m.attrs;
    if (!Object.keys(m).length && r.segment) { const { match: _dropped, ...rest } = r; onchange(rules.map((x, j) => (j === i ? rest : x))); return; }
    update(i, { match: m });
  }
  /** @param {number} i @param {string} segment */
  function setSegment(i, segment) { const { segment: _old, ...rest } = rules[i]; onchange(rules.map((x, j) => (j === i ? (segment ? { ...rest, segment } : { ...rest, match: rest.match ?? {} }) : x))); }
  /** Ids must be unique within the state; count up past every id already in use. */
  function add() { let n = rules.length + 1; while (rules.some((r) => r.id === `rule-${n}`)) n++; onchange([...rules, { id: `rule-${n}`, name: '', match: {}, ...(valueless ? {} : { value: defaultValue }) }]); }
  /** Segments the select offers: the known list plus a referenced key the list does not know (deleted, or past the page). @param {Rule} r */
  const options = (r) => (r.segment && !segments.includes(r.segment) ? [r.segment, ...segments] : segments);
  const segmentOnly = (/** @type {Rule} */ r) => Boolean(r.segment) && !r.match;
  const duplicate = $derived(new Set(rules.map((r) => r.id).filter((id, i, all) => all.indexOf(id) !== i)));
  /** @param {number} i @param {number} dir */
  function move(i, dir) { const j = i + dir; if (j < 0 || j >= rules.length) return; const next = [...rules]; [next[i], next[j]] = [next[j], next[i]]; onchange(next); }
  /** A name change re-derives the id only while the id is still automatic (rule-N or the slug of the old name). */
  function idFor(/** @type {Rule} */ r, /** @type {string} */ name) { const auto = /^rule-\d+$/.test(r.id) || r.id === slug(r.name ?? ''); const next = slug(name); return auto && next ? next : r.id; }
  const slug = (/** @type {string} */ s) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
</script>

<div class="stack">
  {#each rules as r, i (i)}
    <div class="rule">
      <div class="head">
        <span class="badge plain">{i + 1}</span>
        <input id="{idPrefix}-{i}-name" class="input name" placeholder={t('fl.ruleName')} value={r.name ?? ''} {disabled} oninput={(e) => { const name = /** @type {HTMLInputElement} */ (e.currentTarget).value; update(i, { name, id: idFor(r, name) }); }} /><HelpTip text={t('help.fl.ruleName')} for="{idPrefix}-{i}-name" />
        <span class="tools">
          {#if rules.length > 1}
          <button class="btn ghost icon sm up" disabled={disabled || i === 0} onclick={() => move(i, -1)} aria-label={t('fl.moveUp')} title={t('fl.moveUp')}><Icon name="chevron" size={14} /></button>
          <button class="btn ghost icon sm down" disabled={disabled || i === rules.length - 1} onclick={() => move(i, 1)} aria-label={t('fl.moveDown')} title={t('fl.moveDown')}><Icon name="chevron" size={14} /></button>
          {/if}
          <button class="btn ghost icon sm danger" {disabled} onclick={() => onchange(rules.filter((_, j) => j !== i))} aria-label={t('common.delete')} title={t('common.delete')}><Icon name="trash" size={14} /></button>
        </span>
        <span class="mono xs id {duplicate.has(r.id) ? 'danger-text' : 'faint'}">id: {r.id}{#if duplicate.has(r.id)} · {t('fl.duplicateId')}{/if}</span>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
        {#if !valueless && (segments.length || r.segment)}
          <div class="field"><FieldLabel for="{idPrefix}-{i}-segment" help={t('help.fl.ruleSegment')}>{t('fl.inSegment')}</FieldLabel><select id="{idPrefix}-{i}-segment" class="select mono" value={r.segment ?? ''} {disabled} onchange={(e) => setSegment(i, /** @type {HTMLSelectElement} */ (e.currentTarget).value)}><option value="">{t('fl.noSegment')}</option>{#each options(r) as sg (sg)}<option value={sg}>{sg}</option>{/each}</select></div>
        {/if}
        <div class="field"><FieldLabel for="{idPrefix}-{i}-users" help={t('help.fl.ruleUsers')}>{t('fl.userIds')}</FieldLabel><input id="{idPrefix}-{i}-users" class="input mono" value={list(r.match?.userIds)} {disabled} onchange={(e) => updateMatch(i, { userIds: parse(/** @type {HTMLInputElement} */ (e.currentTarget).value) })} placeholder="u_1001, u_1002" /></div>
        <div class="field"><FieldLabel for="{idPrefix}-{i}-emails" help={t('help.fl.ruleEmails')}>{t('fl.emails')}</FieldLabel><input id="{idPrefix}-{i}-emails" class="input mono" value={list(r.match?.emails)} {disabled} onchange={(e) => updateMatch(i, { emails: parse(/** @type {HTMLInputElement} */ (e.currentTarget).value) })} placeholder="ada@example.com" /></div>
        <div class="field"><FieldLabel for="{idPrefix}-{i}-attrs" help={t('help.fl.ruleAttrs')}>{t('fl.attrs')}</FieldLabel><textarea id="{idPrefix}-{i}-attrs" class="textarea mono" rows="2" value={attrsText(r.match?.attrs)} {disabled} onchange={(e) => updateMatch(i, { attrs: parseAttrs(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value) })} placeholder="plan: pro, team"></textarea></div>
        {#if !valueless}<div class="field"><FieldLabel for="{idPrefix}-{i}-value" help={t('help.fl.ruleValue')}>{t('fl.serves')}</FieldLabel><ValueInput id="{idPrefix}-{i}-value" {kind} value={r.value} {disabled} onchange={(v) => update(i, { value: v })} /></div>{/if}
      </div>
      {#if segmentOnly(r)}<p class="xs faint" style="margin:8px 0 0">{t('fl.segmentOnly')}</p>{/if}
    </div>
  {/each}
  {#if !disabled}<div><button class="btn sm" onclick={add}><Icon name="plus" size={14} /> {t('fl.addRule')}</button></div>{/if}
  {#if !rules.length && disabled}<p class="small faint" style="margin:0">{t('fl.noRules')}</p>{/if}
</div>

<style>
  .rule { padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); min-width: 0; }
  .head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; min-width: 0; }
  .head .name { flex: 1 1 140px; min-width: 0; }
  .head .tools { display: inline-flex; gap: 2px; flex: none; }
  .head .tools .up :global(svg) { transform: rotate(-90deg); }
  .head .tools .down :global(svg) { transform: rotate(90deg); }
  .head .id { flex: 1 1 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
