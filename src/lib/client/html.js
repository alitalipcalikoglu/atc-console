/** Text-to-markup helpers for the few places that render markup from data. */
export class Html {
  /** @param {string} text */
  static escape(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
  }

  /**
   * A search highlight: everything is escaped, only the `<mark>` tags the search service wraps
   * around matched terms are kept as tags.
   * @param {string|null|undefined} text
   */
  static marks(text) {
    return Html.escape(text ?? '').replace(/&lt;(\/?)mark&gt;/g, '<$1mark>');
  }
}
