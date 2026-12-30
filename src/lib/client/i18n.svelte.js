import { Dictionary } from './i18n/dictionary.js';

/**
 * Two-language UI strings. `t('key', { n: 3 })` interpolates `{n}`. Language is remembered
 * per browser; the default follows the browser language (Turkish or English).
 */
export class I18n {
  static DICT = Dictionary.join();

  constructor() {
    /** @type {'tr'|'en'} */
    this.lang = $state('en');
  }

  init() {
    let lang = /** @type {'tr'|'en'} */ ('en');
    try {
      const saved = localStorage.getItem('console.lang');
      if (saved === 'tr' || saved === 'en') lang = saved;
      else if (navigator.language.toLowerCase().startsWith('tr')) lang = 'tr';
    } catch { /* storage unavailable */ }
    this.lang = lang;
    document.documentElement.lang = lang;
  }

  /** @param {'tr'|'en'} lang */
  set(lang) {
    this.lang = lang;
    document.documentElement.lang = lang;
    try { localStorage.setItem('console.lang', lang); } catch { /* ignore */ }
  }

  /** Whether a key is translated (in the current language or the English fallback). @param {string} key */
  has(key) {
    return key in I18n.DICT[this.lang] || key in I18n.DICT.en;
  }

  /**
   * `{n}` interpolates. When `n` is exactly 1 and the dictionary has `<key>.one`, that singular form is used
   * ("1 rule", "{n} rules"); a language without one (Turkish) keeps the plain key.
   * @param {string} key
   * @param {Record<string, string|number>} [vars]
   */
  t = (key, vars) => {
    const dict = I18n.DICT[this.lang];
    const singular = vars !== undefined && (vars.n === 1 || vars.n === '1') ? `${key}.one` : null;
    let s = (singular && (dict[singular] ?? I18n.DICT.en[singular])) || dict[key] || I18n.DICT.en[key] || key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export const i18n = new I18n();
export const t = i18n.t;
