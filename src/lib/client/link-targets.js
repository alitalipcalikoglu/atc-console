/**
 * Targeting rules of a short link: the editor works with text rows (comma-separated criteria),
 * the service takes `{ url, weight?, match? }`. Mirrors the service's shapes: country as ISO alpha-2,
 * device one of bot/mobile/desktop/other, language as a 2-3 letter primary subtag; a single value is
 * sent as a string, several as a list. Matching targets share the traffic by weight.
 * @typedef {{ url: string, weight: number|string|null, country: string, device: string, lang: string }} TargetRow
 */
export class LinkTargets {
  static MAX = 20;
  static DEVICES = ['mobile', 'desktop', 'bot', 'other'];

  /** @returns {TargetRow} */
  static blank() {
    return { url: '', weight: 100, country: '', device: '', lang: '' };
  }

  /** "TR, de" → ['TR', 'de']; blank pieces dropped. @param {string} text */
  static list(text) {
    return text.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  }

  /** One criterion of a stored target (a string or a list) as editor text. @param {unknown} v */
  static text(v) {
    return Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '';
  }

  /** @param {any[]|null|undefined} targets @returns {TargetRow[]} */
  static fromApi(targets) {
    return (targets ?? []).map((x) => ({ url: x.url, weight: x.weight ?? 100, country: LinkTargets.text(x.match?.country), device: LinkTargets.text(x.match?.device), lang: LinkTargets.text(x.match?.lang) }));
  }

  /** @param {unknown[]} v */
  static one(v) {
    return v.length === 1 ? v[0] : v;
  }

  /** @param {TargetRow[]} rows */
  static toApi(rows) {
    return rows.map((r) => {
      /** @type {Record<string, unknown>} */ const match = {};
      const country = LinkTargets.list(r.country).map((c) => c.toUpperCase());
      const device = LinkTargets.list(r.device).map((d) => d.toLowerCase());
      const lang = LinkTargets.list(r.lang).map((l) => l.toLowerCase());
      if (country.length) match.country = LinkTargets.one(country);
      if (device.length) match.device = LinkTargets.one(device);
      if (lang.length) match.lang = LinkTargets.one(lang);
      return { url: r.url.trim(), weight: Number(r.weight), ...(Object.keys(match).length ? { match } : {}) };
    });
  }

  /**
   * The first problem of the rows as a dictionary key, or null when they can be saved.
   * @param {TargetRow[]} rows
   * @returns {{ key: string, n?: number }|null}
   */
  static check(rows) {
    if (rows.length > LinkTargets.MAX) return { key: 'sl.targetsMax', n: LinkTargets.MAX };
    for (const r of rows) {
      if (!/^https?:\/\/\S{1,8184}$/i.test(r.url.trim())) return { key: 'sl.targetUrlBad' };
      const w = Number(r.weight);
      if (!Number.isInteger(w) || w < 1 || w > 100) return { key: 'sl.targetWeightBad' };
      if (LinkTargets.list(r.country).some((c) => !/^[A-Za-z]{2}$/.test(c))) return { key: 'sl.targetCountryBad' };
      if (LinkTargets.list(r.device).some((d) => !LinkTargets.DEVICES.includes(d.toLowerCase()))) return { key: 'sl.targetDeviceBad' };
      if (LinkTargets.list(r.lang).some((l) => !/^[A-Za-z]{2,3}$/.test(l))) return { key: 'sl.targetLangBad' };
    }
    return null;
  }

  /** The criteria of a stored target as one line of words, or '' for "everyone". @param {any} target */
  static describe(target) {
    return ['country', 'device', 'lang'].map((k) => (target.match?.[k] === undefined ? '' : `${k} ${LinkTargets.text(target.match[k])}`)).filter(Boolean).join(' · ');
  }
}
