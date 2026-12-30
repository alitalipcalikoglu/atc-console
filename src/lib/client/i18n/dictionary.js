import { SHARED } from './shared.js';
import { CONSOLE } from './console.js';
import { NOTIFY } from './notify.js';
import { AUTH } from './auth.js';
import { MEDIA } from './media.js';
import { GATEWAY } from './gateway.js';
import { AUDIT } from './audit.js';
import { SHORTLINK } from './shortlink.js';
import { FLAGS } from './flags.js';
import { SCHEDULER } from './scheduler.js';
import { WEBHOOK_OUT } from './webhook-out.js';
import { SEARCH } from './search.js';
import { RATELIMIT } from './ratelimit.js';
import { GEO } from './geo.js';
import { CONTENT } from './content.js';
import { EXPORT } from './export.js';
import { RENDER } from './render.js';
import { QUEUE } from './queue.js';
import { BACKUP } from './backup.js';
import { STATUS } from './status.js';
import { PAYMENTS } from './payments.js';

/** Joins the dictionaries of all areas into one per language. */
export class Dictionary {
  static AREAS = [SHARED, CONSOLE, NOTIFY, AUTH, MEDIA, GATEWAY, AUDIT, SHORTLINK, FLAGS, SCHEDULER, WEBHOOK_OUT, SEARCH, RATELIMIT, GEO, CONTENT, EXPORT, RENDER, QUEUE, BACKUP, STATUS, PAYMENTS];

  /** @returns {Record<'tr'|'en', Record<string, string>>} */
  static join() {
    return { en: Object.assign({}, ...Dictionary.AREAS.map((a) => a.en)), tr: Object.assign({}, ...Dictionary.AREAS.map((a) => a.tr)) };
  }
}
