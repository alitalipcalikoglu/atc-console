/** Names for the actions a flag's history records. An action this console does not know is shown as sent. */
export class FlagHistory {
  /** @type {Record<string, string>} */
  static LABELS = {
    'flag.create': 'fl.act.flagCreate',
    'flag.update': 'fl.act.flagUpdate',
    'flag.delete': 'fl.act.flagDelete',
    'env.create': 'fl.act.envCreate',
    'env.update': 'fl.act.envUpdate',
    'env.copy': 'fl.act.envCopy',
    'change.requested': 'fl.act.changeRequested',
    'change.rejected': 'fl.act.changeRejected',
    'change.expired': 'fl.act.changeExpired',
  };

  /** The dictionary key, or null. @param {string} action @returns {string|null} */
  static key(action) {
    return Object.hasOwn(FlagHistory.LABELS, action) ? FlagHistory.LABELS[action] : null;
  }
}
