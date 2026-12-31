/**
 * Validation of the multivariate arms of one environment, shared by the editor and the page that
 * decides whether a draft may be saved. Mirrors the service rules: none at all, or 2..10 arms with
 * unique keys and integer weights that sum to 100.
 */
export class Variations {
  /** @typedef {{ key: string, value: unknown, weight: number|null }} Variation */
  static MIN = 2;
  static MAX = 10;
  /**
   * @param {Variation[]} list
   * @returns {{ key: 'fl.variationsCount'|'fl.weightsSum'|'fl.duplicateKey', n?: number }|null} the first problem, or null when the list is valid
   */
  static check(list) {
    if (!list.length) return null;
    if (list.length < Variations.MIN || list.length > Variations.MAX) return { key: 'fl.variationsCount' };
    if (new Set(list.map((v) => v.key)).size !== list.length) return { key: 'fl.duplicateKey' };
    const sum = list.reduce((a, v) => a + (Number.isInteger(v.weight) ? Number(v.weight) : NaN), 0);
    if (sum !== 100) return { key: 'fl.weightsSum', n: Number.isNaN(sum) ? 0 : sum };
    return null;
  }
  /**
   * Whether every value a number flag would serve is a number; an emptied field is not 0.
   * @param {string} kind @param {unknown[]} values
   */
  static numbersOk(kind, values) {
    return kind !== 'number' || values.every((v) => typeof v === 'number' && Number.isFinite(v));
  }
  /** Spreads 100 over `n` arms as evenly as integers allow (the remainder goes to the first arms). @param {number} n */
  static evenWeights(n) {
    const base = Math.floor(100 / n);
    return Array.from({ length: n }, (_, i) => base + (i < 100 - base * n ? 1 : 0));
  }
}
