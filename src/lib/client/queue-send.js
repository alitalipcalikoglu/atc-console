import { NumberField } from './number-field.js';

/** The message a queue's send dialog posts: an empty number field is left to the queue's own default. */
export class QueueSend {
  static RULES = {
    delay: { min: 0, max: 1209600, optional: true },
    priority: { min: -100, max: 100, optional: true },
    ttl: { min: 0, max: 31536000, optional: true },
  };

  /** @typedef {{ body: unknown, delay: number|null, priority: number|null, key: string, ttl: number|null }} Draft */

  /** @param {Draft} d */
  static valid(d) {
    return NumberField.valid(d.delay, QueueSend.RULES.delay) && NumberField.valid(d.priority, QueueSend.RULES.priority) && NumberField.valid(d.ttl, QueueSend.RULES.ttl);
  }

  /** `ttlSec: 0` (never expire) is sent only when typed. @param {Draft} d */
  static request(d) {
    const delay = NumberField.value(d.delay);
    const priority = NumberField.value(d.priority);
    const ttl = NumberField.value(d.ttl);
    return { body: d.body, ...(delay ? { delaySec: delay } : {}), ...(priority ? { priority } : {}), ...(d.key.trim() ? { dedupeKey: d.key.trim() } : {}), ...(ttl === null ? {} : { ttlSec: ttl }) };
  }
}
