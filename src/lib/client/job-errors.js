/** Refusals of the scheduler that belong to one field of the job form. */
export class JobErrors {
  static TARGET_KEY_CODES = ['TARGET_KEY_MISMATCH', 'UNKNOWN_TARGET_KEY'];

  /** The service's words when it refused the job's target key, else ''. @param {unknown} error */
  static targetKey(error) {
    const e = /** @type {{ code?: string, message?: string }|null|undefined} */ (error);
    return e?.code && JobErrors.TARGET_KEY_CODES.includes(e.code) ? String(e.message) : '';
  }
}
