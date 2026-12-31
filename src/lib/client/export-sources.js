/** The export sources as `/v1/sources` lists them: which of them hold personal data is the service's word, not a list here. */
export class ExportSources {
  /** The labels of the personal-data sources. @param {{ id: string, label: string, personal?: boolean }[]} sources */
  static personalNames(sources) {
    return sources.filter((s) => s.personal).map((s) => s.label);
  }

  /**
   * Whether an export of this source needs an admin export key. A source that is no longer configured
   * counts, as the service counts it.
   * @param {{ id: string, personal?: boolean }[]} sources @param {string} id
   */
  static needsAdminKey(sources, id) {
    return sources.find((s) => s.id === id)?.personal !== false;
  }
}
