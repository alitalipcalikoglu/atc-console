/**
 * Editing helpers for the search index pages: synonym groups and stop-words as text, and the numeric
 * range filters of the filter builder. Mirrors the service's limits (groups of 2-20 entries, entries
 * and words up to 100 characters, 1 000 groups or words, one word per stop-word) so the form can say
 * what is wrong before the service does.
 */
export class SearchTools {
  static MAX_ITEMS = 1000;
  static MAX_GROUP = 20;
  static MAX_ENTRY = 100;
  /** Numeric filter operators the service takes: `gte:10`, `between:10,20`; `eq` is a plain equality value. */
  static OPS = ['gte', 'lte', 'gt', 'lt', 'between', 'eq'];
  static RANGE = /^(gte|lte|gt|lt|between):/;

  /** One group per line, entries comma-separated. @param {string[][]} groups */
  static groupsText(groups) {
    return groups.map((g) => g.join(', ')).join('\n');
  }

  /** @param {string} text @returns {string[][]} */
  static parseGroups(text) {
    return text.split('\n').map((line) => [...new Set(line.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean))]).filter((g) => g.length);
  }

  /** The first problem with a group list, as a message key and values, or null. @param {string[][]} groups @returns {{ key: string, n: number }|null} */
  static groupsProblem(groups) {
    if (groups.length > SearchTools.MAX_ITEMS) return { key: 'se.tooMany', n: SearchTools.MAX_ITEMS };
    const at = groups.findIndex((g) => g.length < 2);
    if (at >= 0) return { key: 'se.groupTooSmall', n: at + 1 };
    const big = groups.findIndex((g) => g.length > SearchTools.MAX_GROUP || g.some((e) => e.length > SearchTools.MAX_ENTRY));
    if (big >= 0) return { key: 'se.groupTooBig', n: big + 1 };
    return null;
  }

  /** One word per entry, separated by commas, spaces or newlines. @param {string[]} words */
  static wordsText(words) {
    return words.join('\n');
  }

  /** @param {string} text */
  static parseWords(text) {
    return [...new Set(text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
  }

  /** @param {string[]} words @returns {{ key: string, n: number }|null} */
  static wordsProblem(words) {
    if (words.length > SearchTools.MAX_ITEMS) return { key: 'se.tooMany', n: SearchTools.MAX_ITEMS };
    if (words.some((w) => w.length > SearchTools.MAX_ENTRY)) return { key: 'se.wordTooLong', n: SearchTools.MAX_ENTRY };
    return null;
  }

  /** Same content, ignoring nothing: a save with no change is not sent. @param {unknown} a @param {unknown} b */
  static same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /**
   * The filter value for one builder row: `gte:10`, `between:10,20`, or the plain value for `eq`.
   * Returns null when the row is incomplete or the numbers are not numbers.
   * @param {string} op @param {string} a @param {string} [b]
   */
  static filterValue(op, a, b = '') {
    const x = a.trim();
    if (!x) return null;
    if (op === 'eq') return x.length <= 200 ? x : null;
    if (!SearchTools.OPS.includes(op)) return null;
    const num = (/** @type {string} */ s) => s !== '' && Number.isFinite(Number(s));
    if (op === 'between') {
      const y = b.trim();
      return num(x) && num(y) ? `between:${x},${y}` : null;
    }
    return num(x) ? `${op}:${x}` : null;
  }

  /** Whether a stored filter value is a range expression (shown as a chip, not as a facet tick). @param {string} v */
  static isRange(v) {
    return SearchTools.RANGE.test(v);
  }
}
