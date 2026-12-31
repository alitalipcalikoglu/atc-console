/** One entry of notify's suppression list. */
export class Suppression {
  /**
   * The recipient's own opt-out lying under a bounce or an operator's block: removing the entry in
   * force uncovers it, and only a second removal allows mail again. `null` otherwise.
   * @param {{ reason: string, optOut?: { reason: string, at: string } | null }} entry
   */
  static underneath(entry) {
    return entry.optOut && entry.reason !== 'unsubscribe' && entry.reason !== 'complaint' ? entry.optOut : null;
  }
}
