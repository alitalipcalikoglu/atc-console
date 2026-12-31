import { Fmt } from './format.js';
import { LinkTargets } from './link-targets.js';
import { NumberField } from './number-field.js';

/**
 * The settings a short link carries besides its URL and code: expiry, click limit, tags, note, redirect
 * kind, UTM, targets, domain, password, interstitial, click webhook, dedupe. The single create dialog, the
 * edit dialog and the batch dialog share one editor state and one body builder; an edit sends only what changed.
 * @typedef {{ expires: string, maxClicks: number|null, tags: string, note: string, permanent: boolean, utm: string, utmParams: Record<string, string>, targets: import('./link-targets.js').TargetRow[], domain: string, interstitial: boolean, webhookUrl: string, passwordMode: string, password: string, dedupe: boolean }} LinkSettingsState
 */
export class LinkSettings {
  static UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'];

  /** Empty = no click limit. */
  static MAX_CLICKS = { min: 1, optional: true };

  /** @returns {LinkSettingsState} */
  static from(/** @type {any} */ initial = null) {
    return {
      expires: Fmt.localInput(initial?.expiresAt ?? null), maxClicks: initial?.maxClicks ?? null,
      tags: (initial?.tags ?? []).join(', '), note: initial?.note ?? '', permanent: initial?.permanent ?? false,
      utm: initial?.utm ?? 'passthrough', utmParams: { ...(initial?.utmParams ?? {}) }, targets: LinkTargets.fromApi(initial?.targets),
      domain: initial?.domain ?? '', interstitial: initial?.interstitial ?? false, webhookUrl: initial?.webhookUrl ?? '',
      passwordMode: initial?.passwordProtected ? 'keep' : 'set', password: '', dedupe: false,
    };
  }

  /** @param {LinkSettingsState} v */
  static fixedParams(v) {
    return LinkSettings.UTM_KEYS.filter((k) => v.utmParams[k]?.trim());
  }

  /** @param {LinkSettingsState} v */
  static problems(v) {
    const passwordNeeded = v.passwordMode === 'set' && v.password !== '';
    const target = LinkTargets.check(v.targets);
    const utm = v.utm === 'fixed' && !LinkSettings.fixedParams(v).length;
    const password = passwordNeeded && (v.password.length < 4 || v.password.length > 200);
    const webhook = v.webhookUrl.trim() !== '' && !/^https:\/\/\S+$/i.test(v.webhookUrl.trim());
    const maxClicks = !NumberField.valid(v.maxClicks, LinkSettings.MAX_CLICKS);
    return { target, utm, password, webhook, maxClicks, passwordNeeded, any: Boolean(target) || utm || password || webhook || maxClicks };
  }

  /** @param {unknown} a @param {unknown} b */
  static #same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /**
   * The body fields for a create (everything shared, defaults omitted) or, with `initial`, an edit (changes only).
   * Returns `{ error: 'date' }` when the expiry is not a date.
   * @param {LinkSettingsState} v @param {any} [initial]
   * @returns {{ body: Record<string, unknown> } | { error: 'date' }}
   */
  static toBody(v, initial = null) {
    /** @type {Record<string, unknown>} */
    const body = { permanent: v.permanent, tags: v.tags.split(',').map((s) => s.trim()).filter(Boolean), note: v.note.trim() || null };
    if (v.expires) {
      const ts = new Date(v.expires).getTime();
      if (Number.isNaN(ts)) return { error: 'date' };
      body.expiresAt = new Date(ts).toISOString();
    } else body.expiresAt = null;
    body.maxClicks = NumberField.value(v.maxClicks);
    // An edit leaves out what still reads as it did: an expired link would be refused its own past date,
    // and a date sent back without its seconds would move the expiry.
    if (initial) {
      const opened = LinkSettings.from(initial);
      if (v.permanent === opened.permanent) delete body.permanent;
      if (v.tags === opened.tags) delete body.tags;
      if (v.note === opened.note) delete body.note;
      if (v.expires === opened.expires) delete body.expiresAt;
      if (NumberField.value(v.maxClicks) === NumberField.value(opened.maxClicks)) delete body.maxClicks;
    }
    const p = LinkSettings.problems(v);
    const params = v.utm === 'fixed' ? Object.fromEntries(LinkSettings.fixedParams(v).map((k) => [k, v.utmParams[k].trim()])) : null;
    const targets = LinkTargets.toApi(v.targets);
    const next = { utm: v.utm, utmParams: params, targets: targets.length ? targets : null, domain: v.domain.trim() || null, interstitial: v.interstitial, webhookUrl: v.webhookUrl.trim() || null };
    if (!initial) {
      // A create names only what departs from the defaults.
      if (v.utm !== 'passthrough') { body.utm = v.utm; body.utmParams = params; }
      if (targets.length) body.targets = targets;
      if (next.domain) body.domain = next.domain;
      if (v.interstitial) body.interstitial = true;
      if (next.webhookUrl) body.webhookUrl = next.webhookUrl;
      if (p.passwordNeeded) body.password = v.password;
      if (v.dedupe) body.dedupe = true;
    } else {
      if (next.utm !== (initial.utm ?? 'passthrough') || !LinkSettings.#same(next.utmParams, initial.utmParams ?? null)) { body.utm = next.utm; body.utmParams = next.utmParams; }
      // Compare in the editor's own normal form: the service may store a single criterion as a one-item list.
      const before = LinkTargets.toApi(LinkTargets.fromApi(initial.targets));
      if (!LinkSettings.#same(targets, before)) body.targets = next.targets;
      if (next.domain !== (initial.domain ?? null)) body.domain = next.domain;
      if (next.interstitial !== initial.interstitial) body.interstitial = next.interstitial;
      if (next.webhookUrl !== (initial.webhookUrl ?? null)) body.webhookUrl = next.webhookUrl;
      if (v.passwordMode === 'remove') body.password = null;
      else if (p.passwordNeeded) body.password = v.password;
    }
    return { body };
  }
}
