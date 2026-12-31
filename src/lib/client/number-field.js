/**
 * What a number field holds. `NumberInput` binds `number | null`: `null` is an emptied field, `NaN`
 * text that is no number. Every form reads its number fields through this, so an empty field never
 * turns into 0: it means "unset" where the field is optional and is invalid where it is required.
 * @typedef {{ min?: number, max?: number, above?: number, integer?: boolean, optional?: boolean }} NumberRules
 *   `above` is an exclusive lower bound. `integer` defaults to true.
 */
export class NumberField {
  /** @param {unknown} v */
  static empty(v) {
    return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
  }

  /** The number, or `null` when the field is empty or holds none. @param {unknown} v @returns {number|null} */
  static value(v) {
    if (NumberField.empty(v)) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * The first thing wrong with the field, as a dictionary key, or null when it can be saved.
   * @param {unknown} v @param {NumberRules} [rules]
   * @returns {{ key: string, n?: string }|null}
   */
  static problem(v, { min, max, above, integer = true, optional = false } = {}) {
    if (NumberField.empty(v)) return optional ? null : { key: 'form.required' };
    const n = Number(v);
    if (!Number.isFinite(n)) return { key: 'form.type' };
    if (above !== undefined && n <= above) return { key: 'form.above', n: String(above) };
    if (min !== undefined && n < min) return { key: 'form.min', n: String(min) };
    if (max !== undefined && n > max) return { key: 'form.max', n: String(max) };
    if (integer && !Number.isInteger(n)) return { key: 'form.integer' };
    return null;
  }

  /** @param {unknown} v @param {NumberRules} [rules] */
  static valid(v, rules) {
    return NumberField.problem(v, rules) === null;
  }

  /**
   * What the input element holds, read the way it is bound.
   * @param {{ value: string, valueAsNumber: number, validity: { badInput: boolean } }} el
   */
  static read(el) {
    if (el.validity.badInput) return NaN;
    return el.value === '' ? null : el.valueAsNumber;
  }
}
