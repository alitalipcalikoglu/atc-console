/** IANA time zones the browser knows, for pickers whose service validates the zone itself. */
export class TimeZones {
  /** The browser's own zone, `UTC` when it cannot tell. */
  static local() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }

  /** Every supported zone plus `UTC` (which `Intl` leaves out), sorted; `extra` zones are added when missing. @param {string[]} [extra] */
  static list(extra = []) {
    const zones = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', ...extra.filter(Boolean)]);
    return [...zones].sort((a, b) => a.localeCompare(b));
  }
}
