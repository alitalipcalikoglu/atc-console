import { i18n } from './i18n.svelte.js';

/**
 * Wording of a failed request. Services answer in English; a code with an `err.<CODE>` entry in the
 * dictionary is one an admin has to act on, and gets a translated sentence that says how.
 */
export class ErrorText {
  /**
   * @param {unknown} err
   * @param {string} [fallback] For an error without a message.
   */
  static of(err, fallback = '') {
    const e = /** @type {{ message?: string, code?: string }} */ (err ?? {});
    const key = `err.${e.code}`;
    return e.code && i18n.has(key) ? i18n.t(key) : e.message || fallback;
  }

  /**
   * Everything a person needs about a failed save: the sentence, the service it came from and the
   * problems it listed. A string is shown as it is.
   * @param {unknown} err
   * @param {string} [fallback] For an error without a message.
   */
  static describe(err, fallback = '') {
    if (typeof err === 'string') return err || fallback;
    const e = /** @type {{ service?: string, details?: any }} */ (err ?? {});
    const parts = [ErrorText.of(err, fallback)];
    if (e.service) parts.push(`(${e.service})`);
    if (Array.isArray(e.details?.problems)) parts.push(e.details.problems.join('; '));
    return parts.join(' ');
  }
}
