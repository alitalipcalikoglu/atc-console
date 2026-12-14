/** The alert webhook URL of a status monitor: https only, as the status service demands (no spaces, a host). */
export class AlertWebhook {
  /** An empty value means "no webhook" and is valid. @param {string} value */
  static valid(value) {
    const v = value.trim();
    return v === '' || (v.length <= 2000 && /^https:\/\/[^\s/]+\S*$/i.test(v));
  }
}
