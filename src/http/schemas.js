import { Ids } from '@atc-web/atc-service-core/ids';

/** JSON Schemas for the console's own API. */
export class Schemas {
  static email = { type: 'string', format: 'email', maxLength: 254 };
  // Console admin username; AdminService trims and lower-cases it before applying the strict rule.
  static username = { type: 'string', minLength: 1, maxLength: 128, pattern: '^\\s*[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\s*$' };
  static password = { type: 'string', minLength: 1, maxLength: 1024 };
  static code = { type: 'string', pattern: '^[0-9]{6}$' };
  static adminId = { type: 'string', pattern: Ids.pattern('adm') };
  static id = { type: 'string', minLength: 1, maxLength: 128, pattern: '^[A-Za-z0-9_.:-]+$' };
  /** Opaque service cursor: passed back verbatim, never built or parsed here. */
  static cursor = { type: 'string', minLength: 1, maxLength: 4096 };
  static sid = { type: 'string', pattern: '^[a-z0-9][a-z0-9-]*$', maxLength: 40 };

  /** @param {string[]} required @param {Record<string, object>} properties */
  static body(required, properties) {
    return { type: 'object', additionalProperties: false, required, properties };
  }

  static login = Schemas.body(['username', 'password'], { username: { type: 'string', minLength: 1, maxLength: 128 }, password: Schemas.password });
  static totp = Schemas.body(['code'], { code: Schemas.code });
  static changePassword = Schemas.body(['currentPassword', 'newPassword'], { currentPassword: Schemas.password, newPassword: Schemas.password });
  static disableTotp = Schemas.body(['password', 'code'], { password: Schemas.password, code: Schemas.code });
  static serviceScope = { type: ['array', 'null'], maxItems: 40, items: Schemas.sid };
  static createAdmin = Schemas.body(['username', 'password', 'role'], { username: Schemas.username, password: Schemas.password, name: { type: 'string', maxLength: 80 }, role: { type: 'string', enum: ['admin', 'viewer'] }, services: Schemas.serviceScope });
  static patchAdmin = { type: 'object', additionalProperties: false, minProperties: 1, properties: { name: { type: 'string', minLength: 1, maxLength: 80 }, role: { type: 'string', enum: ['admin', 'viewer'] }, status: { type: 'string', enum: ['active', 'disabled'] }, services: Schemas.serviceScope } };
  static setPassword = Schemas.body(['password'], { password: Schemas.password });
  static serviceParams = { type: 'object', properties: { sid: Schemas.sid }, required: ['sid'] };
  static serviceIdParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.id }, required: ['sid', 'id'] };
  static serviceEmailParams = { type: 'object', properties: { sid: Schemas.sid, email: { type: 'string', format: 'email', maxLength: 254 } }, required: ['sid', 'email'] };
  static notifyTemplateName = { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,63}$' };
  static serviceNameParams = { type: 'object', properties: { sid: Schemas.sid, name: Schemas.notifyTemplateName }, required: ['sid', 'name'] };
  static notifyMessagesQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      status: { type: 'string', enum: ['scheduled', 'queued', 'processing', 'sent', 'failed', 'cancelled'] }, template: Schemas.notifyTemplateName, to: { type: 'string', format: 'email', maxLength: 254 },
      from: { type: 'string', format: 'date-time' }, to_date: { type: 'string', format: 'date-time' },
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor,
    },
  };
  static notifyRetryMany = Schemas.body(['status'], { status: { type: 'string', enum: ['failed'] }, template: Schemas.notifyTemplateName, since: { type: 'string', format: 'date-time' }, limit: { type: 'integer', minimum: 1, maximum: 500 } });
  static notifyTemplateContent = {
    type: 'object', additionalProperties: false, required: ['appName', 'subject', 'title', 'paragraphs'],
    properties: {
      appName: { type: 'string', minLength: 1, maxLength: 200 }, subject: { type: 'string', minLength: 1, maxLength: 500 }, title: { type: 'string', minLength: 1, maxLength: 500 },
      paragraphs: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'string', minLength: 1, maxLength: 4000 } },
      button: { type: 'object', additionalProperties: false, required: ['label', 'url'], properties: { label: { type: 'string', minLength: 1, maxLength: 120 }, url: { type: 'string', minLength: 1, maxLength: 2048 } } },
      footnote: { type: 'string', minLength: 1, maxLength: 1000 },
    },
  };
  static notifyTemplateCreate = Schemas.body(['name', 'description', 'content', 'sample'], { name: Schemas.notifyTemplateName, description: { type: 'string', minLength: 1, maxLength: 500 }, schema: { type: 'object' }, content: Schemas.notifyTemplateContent, sample: { type: 'object' } });
  static notifyTemplatePatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { description: { type: 'string', minLength: 1, maxLength: 500 }, schema: { type: 'object' }, content: Schemas.notifyTemplateContent, sample: { type: 'object' } } };
  static notifySuppressionQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor, q: { type: 'string', maxLength: 254 } } };
  static notifySuppression = Schemas.body(['email'], { email: { type: 'string', format: 'email', maxLength: 254 }, reason: { type: 'string', enum: ['hard_bounce', 'complaint', 'soft_bounce', 'unsubscribe', 'manual'] }, note: { type: 'string', maxLength: 500 } });
  static serviceIdSubParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.id, sub: Schemas.id }, required: ['sid', 'id', 'sub'] };
  /**
   * A record id the service takes as any text (a search document, a geo place). `.` and `..` are refused:
   * in a URL path they name the parent resource, however they are written.
   */
  static itemId = { type: 'string', minLength: 1, maxLength: 200, not: { enum: ['.', '..'] } };
  static serviceItemParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.id, sub: Schemas.itemId }, required: ['sid', 'id', 'sub'] };
  static mediaQuarantineParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('qua') } }, required: ['sid', 'id'] };
  static mediaTag = { type: 'string', minLength: 1, maxLength: 40, pattern: '^[^\\s,\\p{C}][^,\\p{C}]{0,39}$' };
  static mediaFilesQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor, owner: { type: 'string', pattern: '^[A-Za-z0-9_.-]{1,64}$' },
      deleted: { type: 'string', enum: ['true', 'false'] }, q: { type: 'string', minLength: 1, maxLength: 120 }, mime: { type: 'string', pattern: '^[a-z]+/[a-z0-9.+-]+$', maxLength: 100 },
      sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' }, tag: Schemas.mediaTag,
      endUser: { type: 'string', pattern: '^[A-Za-z0-9._:@|-]{1,128}$' }, unassigned: { type: 'string', enum: ['true', 'false'] },
    },
  };
  /** `endUser` null gives the file to the key itself; `owner` defaults to the file's current key. */
  static mediaOwner = { type: 'object', additionalProperties: false, required: ['endUser'], properties: { owner: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }, endUser: { anyOf: [{ type: 'string', pattern: '^[A-Za-z0-9._:@|-]{1,128}$' }, { type: 'null' }] } } };
  static mediaUploadQuery = { type: 'object', additionalProperties: false, properties: { visibility: { type: 'string', enum: ['public', 'private'] }, name: { type: 'string', maxLength: 255 }, tags: { type: 'string', minLength: 1, maxLength: 820 } } };
  static mediaDeleteQuery = { type: 'object', additionalProperties: false, properties: { permanent: { type: 'string', enum: ['true', 'false'] } } };
  static mediaFilePatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { name: { type: 'string', minLength: 1, maxLength: 255 }, visibility: { type: 'string', enum: ['public', 'private'] }, tags: { type: 'array', maxItems: 20, items: Schemas.mediaTag } } };
  static mediaUploadToken = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' };
  static mediaUploadParams = { type: 'object', properties: { sid: Schemas.sid, token: Schemas.mediaUploadToken }, required: ['sid', 'token'] };
  static mediaChunkParams = { type: 'object', properties: { sid: Schemas.sid, token: Schemas.mediaUploadToken, index: { type: 'string', pattern: '^(0|[1-9][0-9]{0,4})$' } }, required: ['sid', 'token', 'index'] };
  static mediaCompleteQuery = { type: 'object', additionalProperties: false, properties: { name: { type: 'string', maxLength: 255 } } };
  static auditQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      source: { type: 'string', maxLength: 64 }, action: { type: 'string', maxLength: 120 }, actionPrefix: { type: 'string', maxLength: 120 },
      outcome: { type: 'string', enum: ['success', 'failure', 'denied'] }, actorType: { type: 'string', maxLength: 32 }, actorId: { type: 'string', maxLength: 128 },
      targetType: { type: 'string', maxLength: 32 }, targetId: { type: 'string', maxLength: 128 }, ip: { type: 'string', maxLength: 45 }, requestId: { type: 'string', maxLength: 128 },
      from: { type: 'string', maxLength: 40 }, to: { type: 'string', maxLength: 40 },
      receivedFrom: { type: 'string', maxLength: 40 }, receivedTo: { type: 'string', maxLength: 40 }, order: { type: 'string', enum: ['seq', 'at'] },
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor,
      format: { type: 'string', enum: ['ndjson', 'csv'] }, hours: { type: 'string', pattern: '^[0-9]{1,3}$' }, fromSeq: { type: 'string', pattern: '^[0-9]{1,16}$' }, toSeq: { type: 'string', pattern: '^[0-9]{1,16}$' },
    },
  };
  static shortlinkQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      q: { type: 'string', maxLength: 200 }, tag: { type: 'string', maxLength: 40 }, status: { type: 'string', enum: ['active', 'disabled', 'expired', 'exhausted'] },
      createdBy: { type: 'string', maxLength: 64 }, domain: { type: 'string', minLength: 1, maxLength: 253 }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor,
      days: { type: 'string', pattern: '^[0-9]{1,3}$' }, scale: { type: 'string', pattern: '^[0-9]{1,2}$' }, margin: { type: 'string', pattern: '^[0-8]$' },
    },
  };
  static shortlinkBody = {
    url: { type: 'string', minLength: 8, maxLength: 8192 }, slug: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$' }, permanent: { type: 'boolean' }, enabled: { type: 'boolean' },
    expiresAt: { type: 'string', maxLength: 40, nullable: true }, maxClicks: { type: 'integer', minimum: 1, maximum: 1000000000, nullable: true },
    tags: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 40 } }, note: { type: 'string', maxLength: 500, nullable: true },
  };
  static shortlinkMatchList = (/** @type {object} */ item) => ({ oneOf: [item, { type: 'array', minItems: 1, maxItems: 50, items: item }] });
  /** Targeting, UTM, domain, password, interstitial and click webhook, shared by create and patch. `password: null` removes it; the service hashes it and never returns it. */
  static shortlinkOptions = {
    utm: { type: 'string', enum: ['passthrough', 'strip', 'fixed'] },
    utmParams: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, properties: Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'].map((k) => [k, { type: 'string', minLength: 1, maxLength: 200 }])) }] },
    targets: { anyOf: [{ type: 'null' }, { type: 'array', maxItems: 20, items: { type: 'object', additionalProperties: false, required: ['url'], properties: { url: { type: 'string', minLength: 8, maxLength: 8192 }, weight: { type: 'integer', minimum: 1, maximum: 100 }, match: { type: 'object', additionalProperties: false, properties: { country: Schemas.shortlinkMatchList({ type: 'string', pattern: '^[A-Za-z]{2}$' }), device: Schemas.shortlinkMatchList({ type: 'string', enum: ['bot', 'mobile', 'desktop', 'other'] }), lang: Schemas.shortlinkMatchList({ type: 'string', pattern: '^[A-Za-z]{2,3}$' }) } } } } }] },
    domain: { type: ['string', 'null'], maxLength: 253 },
    password: { type: ['string', 'null'], minLength: 4, maxLength: 200 },
    interstitial: { type: 'boolean' },
    webhookUrl: { type: ['string', 'null'], maxLength: 2048 },
  };
  static shortlinkCreate = Schemas.body(['url'], { url: Schemas.shortlinkBody.url, slug: Schemas.shortlinkBody.slug, permanent: Schemas.shortlinkBody.permanent, expiresAt: Schemas.shortlinkBody.expiresAt, maxClicks: Schemas.shortlinkBody.maxClicks, tags: Schemas.shortlinkBody.tags, note: Schemas.shortlinkBody.note, ...Schemas.shortlinkOptions, dedupe: { type: 'boolean' } });
  static shortlinkPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { url: Schemas.shortlinkBody.url, permanent: Schemas.shortlinkBody.permanent, enabled: Schemas.shortlinkBody.enabled, expiresAt: Schemas.shortlinkBody.expiresAt, maxClicks: Schemas.shortlinkBody.maxClicks, tags: Schemas.shortlinkBody.tags, note: Schemas.shortlinkBody.note, ...Schemas.shortlinkOptions } };
  static shortlinkExportQuery = { type: 'object', additionalProperties: false, properties: { format: { type: 'string', enum: ['csv', 'ndjson'] }, from: { type: 'string', maxLength: 40 }, to: { type: 'string', maxLength: 40 } } };
  /** One batch: up to 500 links, each the same shape as a single create. */
  static shortlinkBatch = Schemas.body(['links'], { links: { type: 'array', minItems: 1, maxItems: 500, items: Schemas.shortlinkCreate } });
  static schedulerQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      q: { type: 'string', maxLength: 120 }, tag: { type: 'string', maxLength: 40 }, enabled: { type: 'string', enum: ['true', 'false'] },
      status: { type: 'string', enum: ['pending', 'running', 'retrying', 'succeeded', 'failed', 'skipped', 'cancelled'] }, job: { type: 'string', maxLength: 80 },
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor,
      cron: { type: 'string', maxLength: 100 }, timezone: { type: 'string', maxLength: 64 }, count: { type: 'string', pattern: '^([1-9]|[1-4][0-9]|50)$' },
    },
  };
  static schedulerFields = {
    description: { type: 'string', maxLength: 500 }, tags: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 40 } }, enabled: { type: 'boolean' },
    schedule: { type: 'object', additionalProperties: false, properties: { cron: { type: 'string', minLength: 1, maxLength: 100 }, timezone: { type: 'string', minLength: 1, maxLength: 64 }, at: { type: 'string', minLength: 20, maxLength: 40 } } },
    target: { type: 'object', additionalProperties: false, required: ['url'], properties: { url: { type: 'string', minLength: 8, maxLength: 2048 }, method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }, headers: { type: 'object', maxProperties: 10, additionalProperties: { type: 'string', maxLength: 1024 }, propertyNames: { maxLength: 64 } }, body: {} } },
    targetKey: { type: ['string', 'null'], maxLength: 64 }, timeoutMs: { type: 'integer', minimum: 1000, maximum: 3600000 },
    retry: { type: 'object', additionalProperties: false, properties: { max: { type: 'integer', minimum: 0, maximum: 1000 }, backoffSec: { type: 'integer', minimum: 1, maximum: 86400 } } },
    misfire: { type: 'string', enum: ['fire_now', 'skip', 'catch_up'] }, overlap: { type: 'string', enum: ['skip', 'queue', 'replace'] },
    maxConcurrency: { type: 'integer', minimum: 1, maximum: 64 }, minIntervalSec: { type: 'integer', minimum: 0, maximum: 604800 }, jitterSec: { type: 'integer', minimum: 0, maximum: 300 }, disableAfterFailures: { type: 'integer', minimum: 0, maximum: 1000 },
  };
  static schedulerPause = { type: 'object', additionalProperties: false, properties: { until: { type: 'string', minLength: 20, maxLength: 40 } } };
  static schedulerCreate = Schemas.body(['name', 'schedule', 'target'], { name: { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 }, ...Schemas.schedulerFields });
  static schedulerPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: Schemas.schedulerFields };
  static webhookQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      q: { type: 'string', maxLength: 120 }, status: { type: 'string', enum: ['active', 'paused', 'disabled', 'pending', 'running', 'retrying', 'succeeded', 'failed', 'cancelled'] },
      event: { type: 'string', maxLength: 120 }, type: { type: 'string', maxLength: 120 }, subscription: { type: 'string', pattern: Ids.pattern('sub') },
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor,
    },
  };
  static webhookFields = {
    name: { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 }, url: { type: 'string', minLength: 8, maxLength: 2048 },
    events: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', minLength: 1, maxLength: 120 } }, description: { type: 'string', maxLength: 500 },
    headers: { type: 'object', maxProperties: 10, additionalProperties: { type: 'string', maxLength: 1024 }, propertyNames: { maxLength: 64 } }, enabled: { type: 'boolean' },
    retry: { type: ['object', 'null'], additionalProperties: false, required: ['maxAttempts'], properties: { maxAttempts: { type: 'integer', minimum: 1, maximum: 50 }, backoffBaseSec: { type: 'integer', minimum: 1, maximum: 604800 }, backoffCapSec: { type: 'integer', minimum: 1, maximum: 604800 } } },
    timeoutMs: { type: ['integer', 'null'], minimum: 1000, maximum: 120000 },
    filter: { type: 'array', maxItems: 20, items: { type: 'object', additionalProperties: false, required: ['path', 'op'], properties: { path: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*$' }, op: { type: 'string', enum: ['eq', 'neq', 'in', 'exists'] }, value: {} } } },
    maxPerSecond: { type: 'integer', minimum: 0, maximum: 10000 },
    // Write-only receiver credential; the service answers with a summary (`secret: set`).
    auth: { type: ['object', 'null'], additionalProperties: false, required: ['type'], properties: { type: { type: 'string', enum: ['oauth2', 'bearer', 'basic'] }, tokenUrl: { type: 'string', minLength: 8, maxLength: 2048 }, clientId: { type: 'string', minLength: 1, maxLength: 200 }, clientSecret: { type: 'string', minLength: 1, maxLength: 1000 }, scope: { type: 'string', maxLength: 500 }, token: { type: 'string', minLength: 1, maxLength: 4096 }, username: { type: 'string', minLength: 1, maxLength: 200 }, password: { type: 'string', maxLength: 1000 } } },
  };
  static webhookRedeliver = Schemas.body(['since'], { since: { type: 'string', minLength: 20, maxLength: 40 }, until: { type: 'string', minLength: 20, maxLength: 40 }, types: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'string', minLength: 1, maxLength: 120 } }, limit: { type: 'integer', minimum: 1, maximum: 1000 }, cursor: Schemas.cursor });
  static webhookCreate = Schemas.body(['name', 'url', 'events'], Schemas.webhookFields);
  static webhookPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: Schemas.webhookFields };
  static webhookReplay = Schemas.body(['from'], { from: { type: 'string', minLength: 20, maxLength: 40 }, to: { type: 'string', minLength: 20, maxLength: 40 }, limit: { type: 'integer', minimum: 1, maximum: 1000 }, cursor: Schemas.cursor });
  static searchName = { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 };
  static searchSyncParams = { type: 'object', properties: { sid: Schemas.sid, namespace: { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 64 } }, required: ['sid', 'namespace'] };
  static searchIndexFields = { description: { type: 'string', maxLength: 500 }, weights: { type: 'object', additionalProperties: false, properties: { title: { type: 'number' }, body: { type: 'number' }, tags: { type: 'number' } } }, facets: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 64 } }, language: { type: 'string', enum: ['none', 'tr'] }, typoTolerance: { type: 'boolean' } };
  static searchIndexCreate = Schemas.body(['name'], { name: Schemas.searchName, ...Schemas.searchIndexFields });
  static searchIndexPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: Schemas.searchIndexFields };
  static searchQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  /** Browse takes search's query grammar: `q`, `facets` and one `filter.<key>` per attribute (repeat it for whole values); never `sort` or `highlight`. */
  static searchBrowseQuery = {
    type: 'object', additionalProperties: false,
    properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor, q: { type: 'string', maxLength: 500 }, facets: { type: 'string', maxLength: 1000 } },
    patternProperties: { '^filter\\..{1,64}$': { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'array', maxItems: 50, items: { type: 'string', maxLength: 2000 } }] } },
  };
  static searchBody = Schemas.body([], { q: { type: 'string', maxLength: 500 }, filters: { type: 'object', maxProperties: 20, additionalProperties: { type: 'array', maxItems: 50, items: { type: 'string', maxLength: 200 } } }, facets: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 64 } }, limit: { type: 'integer', minimum: 1, maximum: 100 }, cursor: Schemas.cursor, highlight: { type: 'boolean' }, sort: { type: 'string', enum: ['relevance', 'newest', 'oldest'] }, typo: { type: 'boolean' } });
  /** Whole-list replacements: the service stores exactly what is sent (`[]` empties the list). */
  static searchSynonyms = Schemas.body(['groups'], { groups: { type: 'array', maxItems: 1000, items: { type: 'array', minItems: 2, maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 100 } } } });
  static searchStopwords = Schemas.body(['words'], { words: { type: 'array', maxItems: 1000, items: { type: 'string', minLength: 1, maxLength: 100 } } });
  static searchUpsert = Schemas.body(['documents'], { documents: { type: 'array', minItems: 1, maxItems: 500, items: { type: 'object', required: ['id', 'title'], additionalProperties: false, properties: { id: { type: 'string', minLength: 1, maxLength: 200 }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', maxItems: 100, items: { type: 'string', maxLength: 100 } }, attrs: { type: 'object' }, url: { type: 'string', maxLength: 2048 } } } } });
  static rlName = { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 };
  static rlSubject = { type: 'string', minLength: 1, maxLength: 200, pattern: '^[^\\u0000-\\u001f\\u007f]+$' };
  static rlLimits = { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', additionalProperties: false, required: ['window', 'limit'], properties: { window: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 0 } } } };
  static rlAlgorithm = { type: 'string', enum: ['sliding', 'token_bucket', 'leaky_bucket'] };
  static rlCapacity = { type: 'integer', minimum: 0, maximum: 1000000000 };
  static rlRate = { type: 'number', exclusiveMinimum: 0, maximum: 1000000 };
  /** Policy fields by algorithm: sliding takes `limits`, token_bucket `capacity` + `refillPerSec`, leaky_bucket `capacity` + `drainPerSec`; the service refuses mixtures. */
  static rlPolicyFields = { description: { type: 'string', maxLength: 500 }, algorithm: Schemas.rlAlgorithm, limits: Schemas.rlLimits, capacity: Schemas.rlCapacity, refillPerSec: Schemas.rlRate, drainPerSec: Schemas.rlRate, dryRun: { type: 'boolean' } };
  static rlPolicyCreate = Schemas.body(['name'], { name: Schemas.rlName, ...Schemas.rlPolicyFields });
  static rlPolicyPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: Schemas.rlPolicyFields };
  static rlOverride = { type: 'object', additionalProperties: false, minProperties: 1, properties: { limits: Schemas.rlLimits, capacity: Schemas.rlCapacity, refillPerSec: Schemas.rlRate, drainPerSec: Schemas.rlRate, note: { type: 'string', maxLength: 500 }, expiresAt: { type: ['string', 'null'], maxLength: 40 } } };
  static rlBlock = Schemas.body(['subject'], { subject: Schemas.rlSubject, reason: { type: 'string', maxLength: 500 }, expiresAt: { type: ['string', 'null'], maxLength: 40 } });
  /** Exactly one of `subjects` (at most 500) or `all: true` (admin key at the service). */
  static rlResetMany = { type: 'object', additionalProperties: false, properties: { subjects: { type: 'array', minItems: 1, maxItems: 500, items: Schemas.rlSubject }, all: { const: true } }, oneOf: [{ required: ['subjects'] }, { required: ['all'] }] };
  static rlSubjectParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.id, sub: { ...Schemas.rlSubject, not: { enum: ['.', '..'] } } }, required: ['sid', 'id', 'sub'] };
  static rlCheck = Schemas.body(['policy', 'subject'], { policy: Schemas.rlName, subject: Schemas.rlSubject, cost: { type: 'integer', minimum: 0, maximum: 1000000 }, peek: { type: 'boolean' } });
  static rlStatsQuery = { type: 'object', additionalProperties: false, properties: { hours: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|[1-6][0-9][0-9]|7[0-1][0-9]|720)$' } } };
  static rlTopQuery = { type: 'object', additionalProperties: false, properties: { window: { type: 'string', pattern: '^[1-9][0-9]{0,7}$' }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static rlPoliciesQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static geoLang = { type: 'string', minLength: 2, maxLength: 35, pattern: '^[A-Za-z0-9-]+$' };
  static geoIpQuery = { type: 'object', additionalProperties: false, required: ['ip'], properties: { ip: { type: 'string', minLength: 2, maxLength: 64 }, lang: Schemas.geoLang } };
  static geoIpBatch = Schemas.body(['ips'], { ips: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', minLength: 2, maxLength: 64 } }, lang: Schemas.geoLang });
  static geoCountriesQuery = { type: 'object', additionalProperties: false, properties: { q: { type: 'string', maxLength: 100 }, continent: { type: 'string', pattern: '^[A-Za-z]{2}$' }, eu: { type: 'string', enum: ['true', 'false'] }, currency: { type: 'string', pattern: '^[A-Za-z]{3}$' }, lang: Schemas.geoLang } };
  static geoTimezonesQuery = { type: 'object', additionalProperties: false, properties: { country: { type: 'string', minLength: 2, maxLength: 3 }, q: { type: 'string', maxLength: 100 }, lang: Schemas.geoLang } };
  static geoPhoneQuery = { type: 'object', additionalProperties: false, required: ['number'], properties: { number: { type: 'string', minLength: 1, maxLength: 40 }, country: { type: 'string', minLength: 2, maxLength: 3 } } };
  static geoPair = { type: 'string', pattern: '^\\s*-?\\d{1,3}(\\.\\d+)?\\s*,\\s*-?\\d{1,3}(\\.\\d+)?\\s*$' };
  static geoDistanceQuery = { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: Schemas.geoPair, to: Schemas.geoPair } };
  static geoCoord = { type: 'string', pattern: '^-?\\d{1,3}(\\.\\d+)?$' };
  static geoReverseQuery = { type: 'object', additionalProperties: false, required: ['lat', 'lon'], properties: { lat: Schemas.geoCoord, lon: Schemas.geoCoord, collection: Schemas.rlName, limit: { type: 'string', pattern: '^([1-9]|10)$' } } };
  static geoTimezoneLocateQuery = { type: 'object', additionalProperties: false, required: ['lat', 'lon'], properties: { lat: Schemas.geoCoord, lon: Schemas.geoCoord, lang: Schemas.geoLang } };
  static geoCidrBatch = Schemas.body(['cidrs'], { cidrs: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', minLength: 2, maxLength: 64 } }, lang: Schemas.geoLang });
  static geoPlacesSearchQuery = { type: 'object', additionalProperties: false, required: ['q'], properties: { q: { type: 'string', minLength: 1, maxLength: 100 }, collection: Schemas.rlName, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static geoCollectionCreate = Schemas.body(['name'], { name: Schemas.rlName, description: { type: 'string', maxLength: 500 } });
  static geoCollectionPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { description: { type: 'string', maxLength: 500 } } };
  static geoPlaces = Schemas.body(['places'], { places: { type: 'array', minItems: 1, maxItems: 5000, items: { type: 'object', additionalProperties: false, required: ['id', 'name', 'lat', 'lng'], properties: { id: { type: 'string', minLength: 1, maxLength: 200 }, name: { type: 'string', maxLength: 200 }, lat: { type: 'number' }, lng: { type: 'number' }, attrs: { type: 'object', maxProperties: 50 } } } } });
  static geoNearbyQuery = { type: 'object', additionalProperties: false, required: ['lat', 'lng'], properties: { lat: { type: 'string', pattern: '^-?\\d{1,3}(\\.\\d+)?$' }, lng: { type: 'string', pattern: '^-?\\d{1,3}(\\.\\d+)?$' }, radius: { type: 'string', pattern: '^\\d{1,5}(\\.\\d+)?$' }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' } } };
  static contentNs = { type: 'string', pattern: '^[a-z][a-z0-9-]{0,63}$' };
  static contentLocale = { type: 'string', minLength: 2, maxLength: 35, pattern: '^[A-Za-z0-9-]+$' };
  static contentFallback = { anyOf: [Schemas.contentLocale, { type: 'null' }] };
  static contentNamespaceCreate = Schemas.body(['name', 'defaultLocale'], { name: Schemas.contentNs, defaultLocale: Schemas.contentLocale, description: { type: 'string', maxLength: 500 }, locales: { type: 'array', maxItems: 500, items: Schemas.body(['locale'], { locale: Schemas.contentLocale, fallback: Schemas.contentFallback }) } });
  static contentNamespacePatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { description: { type: 'string', maxLength: 500 }, defaultLocale: Schemas.contentLocale } };
  static contentLocalePut = Schemas.body([], { fallback: Schemas.contentFallback });
  static contentKeyPut = Schemas.body([], { description: { type: 'string', maxLength: 500 }, values: { type: 'object', maxProperties: 500, additionalProperties: { anyOf: [{ type: 'string', maxLength: 100000 }, { type: 'null' }] } } });
  static contentImport = Schemas.body(['locale', 'strings'], { locale: Schemas.contentLocale, strings: { type: 'object' }, mode: { type: 'string', enum: ['merge', 'replace'] } });
  static contentImportQuery = { type: 'object', additionalProperties: false, properties: { dryRun: { type: 'string', enum: ['true', 'false'] } } };
  static contentNamespacesQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|[1-4][0-9][0-9]|500)$' }, cursor: Schemas.cursor } };
  static contentKey = { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]{0,127}$' };
  static contentAssignee = { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$' };
  static contentPageQuery = { type: 'object', additionalProperties: false, properties: { locale: Schemas.contentLocale, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static contentCommentParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.contentNs, sub: Schemas.contentKey, third: { type: 'string', pattern: '^[1-9][0-9]{0,15}$' } }, required: ['sid', 'id', 'sub', 'third'] };
  static contentKeyParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.contentNs, sub: Schemas.contentKey }, required: ['sid', 'id', 'sub'] };
  static contentComment = Schemas.body(['text'], { text: { type: 'string', minLength: 1, maxLength: 2000 }, mediaId: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$' } });
  static contentMt = Schemas.body(['target'], { target: Schemas.contentLocale, overwrite: { type: 'boolean' } });
  static contentAssign = Schemas.body(['assignee'], { assignee: { anyOf: [Schemas.contentAssignee, { type: 'null' }] } });
  static contentReviewItemParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.contentNs, sub: { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]{0,127}:[A-Za-z0-9-]{2,35}$' } }, required: ['sid', 'id', 'sub'] };
  static contentReviewsQuery = { type: 'object', additionalProperties: false, properties: { assignee: Schemas.contentAssignee, state: { type: 'string', enum: ['pending', 'approved', 'rejected'] }, namespace: Schemas.contentNs, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static contentDiffParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.contentNs, sub: { type: 'string', pattern: '^[1-9][0-9]{0,9}$' }, third: { type: 'string', pattern: '^[1-9][0-9]{0,9}$' } }, required: ['sid', 'id', 'sub', 'third'] };
  static contentTmQuery = { type: 'object', additionalProperties: false, required: ['q', 'source', 'target'], properties: { q: { type: 'string', minLength: 1, maxLength: 500 }, source: Schemas.contentLocale, target: Schemas.contentLocale, limit: { type: 'string', pattern: '^([1-9]|10)$' } } };
  static contentReview = Schemas.body(['items', 'decision'], { decision: { type: 'string', enum: ['approve', 'reject'] }, note: { type: 'string', maxLength: 500 }, items: { type: 'array', minItems: 1, maxItems: 500, items: { type: 'object', additionalProperties: false, required: ['key', 'locale'], properties: { key: { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]{0,127}$' }, locale: Schemas.contentLocale, value: { type: 'string', maxLength: 1000000 } } } } });
  static contentPublish = Schemas.body([], { note: { type: 'string', maxLength: 500 } });
  static contentRollback = Schemas.body(['release'], { release: { type: 'integer', minimum: 1, maximum: 1000000000 }, note: { type: 'string', maxLength: 500 }, restoreDraft: { type: 'boolean' } });
  static contentKeysQuery = { type: 'object', additionalProperties: false, properties: { q: { type: 'string', minLength: 1, maxLength: 120 }, missing: Schemas.contentLocale, review: { type: 'string', enum: ['pending', 'approved', 'rejected'] }, reviewLocale: Schemas.contentLocale, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static contentExportQuery = { type: 'object', additionalProperties: false, properties: { source: { type: 'string', enum: ['draft', 'published'] }, format: { type: 'string', enum: ['flat', 'nested'] } } };
  static contentReleaseParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.contentNs, sub: { type: 'string', pattern: '^[1-9][0-9]{0,9}$' } }, required: ['sid', 'id', 'sub'] };
  static contentReleasesQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static exportId = { type: 'string', pattern: Ids.pattern('exp') };
  static exportParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.exportId }, required: ['sid', 'id'] };
  static exportSource = { type: 'string', pattern: '^atc-[a-z][a-z0-9-]{0,30}$' };
  static exportFormat = { type: 'string', enum: ['csv', 'ndjson', 'xlsx'] };
  static exportFilters = { type: 'object', maxProperties: 20, additionalProperties: { type: 'string', maxLength: 254 } };
  static exportColumns = { type: 'array', minItems: 1, maxItems: 64, items: Schemas.body(['key'], { key: { type: 'string', minLength: 1, maxLength: 64 }, header: { type: 'string', minLength: 1, maxLength: 200 } }) };
  static exportCsv = { type: 'object', additionalProperties: false, properties: { delimiter: { type: 'string', enum: [',', ';', '\t'] }, bom: { type: 'boolean' } } };
  static exportCompress = { type: 'string', enum: ['gzip'] };
  static exportCreate = Schemas.body(['source', 'format'], { source: Schemas.exportSource, format: Schemas.exportFormat, filters: Schemas.exportFilters, csv: Schemas.exportCsv, columns: Schemas.exportColumns, compress: Schemas.exportCompress, notifyEmail: Schemas.email });
  static exportScheduleId = { type: 'string', pattern: Ids.pattern('sch') };
  static exportScheduleParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.exportScheduleId }, required: ['sid', 'id'] };
  static exportTimezone = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[A-Za-z][A-Za-z0-9_+/-]*$' };
  static exportCatchUp = { type: 'string', enum: ['none', 'one', 'all'] };
  static exportScheduleCreate = Schemas.body(['cron', 'timezone', 'catchUp', 'source', 'format'], { name: { type: 'string', minLength: 1, maxLength: 100 }, cron: { type: 'string', minLength: 1, maxLength: 100 }, timezone: Schemas.exportTimezone, catchUp: Schemas.exportCatchUp, enabled: { type: 'boolean' }, source: Schemas.exportSource, format: Schemas.exportFormat, filters: Schemas.exportFilters, csv: Schemas.exportCsv, columns: Schemas.exportColumns, compress: Schemas.exportCompress, notifyEmail: Schemas.email });
  /** Any subset of the create fields; `null` clears name, columns, compress and notifyEmail. */
  static exportSchedulePatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { name: { type: ['string', 'null'], minLength: 1, maxLength: 100 }, cron: { type: 'string', minLength: 1, maxLength: 100 }, timezone: Schemas.exportTimezone, catchUp: Schemas.exportCatchUp, enabled: { type: 'boolean' }, source: Schemas.exportSource, format: Schemas.exportFormat, filters: Schemas.exportFilters, csv: Schemas.exportCsv, columns: { anyOf: [Schemas.exportColumns, { type: 'null' }] }, compress: { anyOf: [Schemas.exportCompress, { type: 'null' }] }, notifyEmail: { anyOf: [Schemas.email, { type: 'null' }] } } };
  static exportScheduleListQuery = { type: 'object', additionalProperties: false, properties: { enabled: { type: 'string', enum: ['true', 'false'] }, source: Schemas.exportSource, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static exportListQuery = { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['queued', 'running', 'succeeded', 'failed', 'cancelled'] }, source: { type: 'string', pattern: '^atc-[a-z][a-z0-9-]{0,30}$' }, scheduleId: { type: 'string', pattern: Ids.pattern('sch') }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static renderName = { type: 'string', pattern: '^[a-z][a-z0-9-]{0,63}$' };
  static renderParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.renderName }, required: ['sid', 'id'] };
  static renderVersionParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.renderName, sub: { type: 'string', pattern: '^[1-9][0-9]{0,8}$' } }, required: ['sid', 'id', 'sub'] };
  // Layouts are validated by the render service itself (its schema names the failing block); the console only bounds the shape.
  static renderLayout = { type: 'object', required: ['blocks'], properties: { blocks: { type: 'array', minItems: 1, maxItems: 1000 } } };
  static renderCreate = Schemas.body(['name', 'layout'], { name: Schemas.renderName, description: { type: 'string', maxLength: 500 }, layout: Schemas.renderLayout, note: { type: 'string', maxLength: 500 }, sampleData: { type: 'object' } });
  static renderDescribe = Schemas.body(['description'], { description: { type: 'string', maxLength: 500 } });
  static renderPublish = Schemas.body(['layout'], { layout: Schemas.renderLayout, note: { type: 'string', maxLength: 500 }, sampleData: { type: 'object' } });
  static renderPreview = Schemas.body(['layout'], { layout: Schemas.renderLayout, data: { type: 'object' }, pdfa: { type: 'boolean' } });
  /** Preview of a stored version: without `data` the service renders the version's own sample data. */
  static renderTemplatePreview = Schemas.body([], { version: { type: 'integer', minimum: 1 }, data: { type: 'object' }, pdfa: { type: 'boolean' } });
  static renderJobParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('rnd') } }, required: ['sid', 'id'] };
  static renderJobsQuery = { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['queued', 'running', 'succeeded', 'failed', 'cancelled'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static renderJob = Schemas.body(['template'], { template: Schemas.renderName, version: { type: 'integer', minimum: 1 }, data: { type: 'object' }, filename: { type: 'string', minLength: 1, maxLength: 120 }, store: { type: 'boolean' }, pdfa: { type: 'boolean' } });
  static queueName = { type: 'string', pattern: '^[a-z][a-z0-9._-]{0,63}$' };
  static queueMessageId = { type: 'string', pattern: Ids.pattern('msg') };
  static queueParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.queueName }, required: ['sid', 'id'] };
  static queueMessageParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.queueName, sub: Schemas.queueMessageId }, required: ['sid', 'id', 'sub'] };
  /** The export takes the same filters, but its page size runs up to the service's EXPORT_MAX_ROWS (which caps it). */
  static auditExportQuery = { ...Schemas.auditQuery, properties: { ...Schemas.auditQuery.properties, limit: { type: 'string', pattern: '^[1-9][0-9]{0,6}$' } } };
  static auditHoldId = { type: 'string', pattern: Ids.pattern('hld') };
  static auditHoldParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.auditHoldId }, required: ['sid', 'id'] };
  static auditHoldsQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static auditAnchorsQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static auditAcknowledge = Schemas.body(['seq', 'reason'], { seq: { type: 'integer', minimum: 1 }, reason: { type: 'string', maxLength: 500, pattern: '\\S' } });
  static auditHoldCreate = Schemas.body(['from', 'to', 'reason'], { source: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }, from: { type: 'string', format: 'date-time' }, to: { type: 'string', format: 'date-time' }, reason: { type: 'string', minLength: 1, maxLength: 500 } });
  static queuePut = { type: 'object', additionalProperties: false, properties: { description: { type: 'string', maxLength: 500 }, visibilitySec: { type: 'integer', minimum: 1, maximum: 43200 }, maxAttempts: { type: 'integer', minimum: 1, maximum: 100 }, backoffBaseSec: { type: 'integer', minimum: 0, maximum: 86400 }, backoffMaxSec: { type: 'integer', minimum: 0, maximum: 604800 }, paused: { type: 'boolean' }, defaultTtlSec: { type: 'integer', minimum: 0, maximum: 31536000 }, deadLetterQueue: { anyOf: [{ type: 'null' }, Schemas.queueName] }, maxDepth: { type: 'integer', minimum: 0, maximum: 100000000 }, push: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['url'], properties: { url: { type: 'string', minLength: 8, maxLength: 2048 }, secret: { type: 'string', minLength: 32, maxLength: 256 }, concurrency: { type: 'integer', minimum: 1, maximum: 32 }, retry: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['maxAttempts'], properties: { maxAttempts: { type: 'integer', minimum: 1, maximum: 100 }, backoffBaseSec: { type: 'integer', minimum: 0, maximum: 86400 }, backoffCapSec: { type: 'integer', minimum: 0, maximum: 604800 } } }] }, timeoutMs: { type: ['integer', 'null'], minimum: 500, maximum: 120000 } } }] } } };
  static queueDeleteQuery = { type: 'object', additionalProperties: false, properties: { force: { type: 'string', enum: ['true', 'false'] } } };
  static queuePurge = Schemas.body(['state'], { state: { type: 'string', enum: ['ready', 'dead', 'all'] } });
  static queueRedrive = { type: 'object', additionalProperties: false, properties: { ids: { type: 'array', minItems: 1, maxItems: 1000, items: Schemas.queueMessageId }, all: { const: true }, back: { type: 'boolean' } } };
  static queueEnqueue = Schemas.body(['body'], { body: {}, delaySec: { type: 'integer', minimum: 0, maximum: 1209600 }, priority: { type: 'integer', minimum: -100, maximum: 100 }, dedupeKey: { type: 'string', minLength: 1, maxLength: 200 }, ttlSec: { type: 'integer', minimum: 0, maximum: 31536000 } });
  static queueMessagesQuery = { type: 'object', additionalProperties: false, properties: { state: { type: 'string', enum: ['ready', 'delayed', 'leased', 'dead'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static backupSource = { type: 'string', pattern: '^[a-z][a-z0-9-]{0,63}$' };
  static backupId = { type: 'string', pattern: Ids.pattern('bk') };
  static backupSourceParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.backupSource }, required: ['sid', 'id'] };
  static backupParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.backupId }, required: ['sid', 'id'] };
  static backupListQuery = { type: 'object', additionalProperties: false, properties: { source: Schemas.backupSource, status: { type: 'string', enum: ['running', 'ok', 'failed'] }, safety: { type: 'string', enum: ['true', 'false'] }, authenticated: { type: 'string', enum: ['true', 'false'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static backupImport = { type: 'object', additionalProperties: false, properties: { allowUnauthenticated: { type: 'boolean' } } };
  static backupReconcile = { type: 'object', additionalProperties: false, properties: { deleteOrphans: { type: 'array', minItems: 1, maxItems: 100, uniqueItems: true, items: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' } } } };
  static backupRestore = { type: 'object', additionalProperties: false, properties: { target: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$' }, overwrite: { type: 'boolean' }, live: { type: 'boolean' }, confirm: { type: 'string', maxLength: 64 }, force: { type: 'boolean' }, from: { type: 'string', enum: ['local', 'media'] } } };
  static backupWalQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static statusMonitorId = { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$' };
  static statusMonitorParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.statusMonitorId }, required: ['sid', 'id'] };
  static statusMonitorPut = { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: ['http', 'tcp', 'tls', 'dns', 'heartbeat'] }, dnsType: { type: 'string', enum: ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'] }, expectText: { type: ['string', 'null'], maxLength: 200 }, warnDays: { type: 'integer', minimum: 1, maximum: 365 }, graceSec: { type: 'integer', minimum: 0, maximum: 86400 }, rotateToken: { type: 'boolean' }, name: { type: 'string', minLength: 1, maxLength: 100 }, description: { type: 'string', maxLength: 500 }, url: { type: 'string', minLength: 1, maxLength: 2000 }, method: { type: 'string', enum: ['GET', 'HEAD'] }, intervalSec: { type: 'integer', minimum: 10, maximum: 86400 }, timeoutMs: { type: 'integer', minimum: 500, maximum: 60000 }, expectStatus: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'integer', minimum: 100, maximum: 599 } }, failThreshold: { type: 'integer', minimum: 1, maximum: 20 }, public: { type: 'boolean' }, paused: { type: 'boolean' }, alerts: { type: ['object', 'null'], additionalProperties: false, properties: { emails: { type: 'array', maxItems: 10, items: { type: 'string', format: 'email', maxLength: 254 } }, webhookUrl: { type: ['string', 'null'], minLength: 1, maxLength: 2000 }, keepWebhook: { type: 'boolean' }, severity: { type: 'string', enum: ['all', 'down_only'] } } } } };
  static statusMaintenanceParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('mnt') } }, required: ['sid', 'id'] };
  static statusRecurrence = { type: ['object', 'null'], additionalProperties: false, required: ['every'], properties: { every: { type: 'string', enum: ['day', 'week', 'month'] }, count: { type: 'integer', minimum: 2, maximum: 1000 }, until: { type: 'string', format: 'date-time' } } };
  static statusMaintenanceFields = { title: { type: 'string', minLength: 1, maxLength: 120 }, message: { type: 'string', maxLength: 1000 }, monitors: { type: ['array', 'null'], maxItems: 100, items: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$' } }, startsAt: { type: 'string', format: 'date-time' }, endsAt: { type: 'string', format: 'date-time' }, recurrence: Schemas.statusRecurrence };
  static statusMaintenanceCreate = Schemas.body(['title', 'startsAt', 'endsAt'], Schemas.statusMaintenanceFields);
  static statusMaintenancePatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: Schemas.statusMaintenanceFields };
  static statusMaintenanceQuery = { type: 'object', additionalProperties: false, properties: { state: { type: 'string', enum: ['current', 'upcoming', 'past'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static statusPostmortem = Schemas.body(['postmortem'], { postmortem: { type: ['string', 'null'], maxLength: 20000 } });
  static statusIncidentParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('inc') } }, required: ['sid', 'id'] };
  static statusIncidentUpdate = Schemas.body(['status', 'message'], { status: { type: 'string', enum: ['investigating', 'identified', 'monitoring', 'resolved'] }, message: { type: 'string', minLength: 1, maxLength: 2000 } });
  static statusSubscriberParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('sub') } }, required: ['sid', 'id'] };
  static statusAlertId = { type: 'string', pattern: Ids.pattern('alr') };
  static statusAlertParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.statusAlertId }, required: ['sid', 'id'] };
  static statusAlertsQuery = { type: 'object', additionalProperties: false, properties: { state: { type: 'string', enum: ['open', 'acked'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static statusChecksQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static statusIncidentsQuery = { type: 'object', additionalProperties: false, properties: { monitor: Schemas.statusMonitorId, state: { type: 'string', enum: ['open', 'closed'] }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  /** A service's dead outbox events (payments, media and notify share the shape). */
  static deadEventsQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static requeueDead = { type: 'object', additionalProperties: false, minProperties: 1, maxProperties: 1, properties: { seqs: { type: 'array', minItems: 1, maxItems: 500, uniqueItems: true, items: { type: 'integer', minimum: 1 } }, all: { type: 'boolean', const: true } } };
  static paymentLedgerQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static paymentId = { type: 'string', pattern: Ids.pattern('pay') };
  static paymentParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.paymentId }, required: ['sid', 'id'] };
  static paymentReconcile = { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'string', format: 'date-time' }, to: { type: 'string', format: 'date-time' }, repair: { type: 'boolean' } } };
  static paymentCustomerId = { type: 'string', pattern: Ids.pattern('cst') };
  static paymentCustomerParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.paymentCustomerId }, required: ['sid', 'id'] };
  static paymentMethodParams = { type: 'object', properties: { sid: Schemas.sid, id: Schemas.paymentCustomerId, sub: { type: 'string', pattern: '^pm_[A-Za-z0-9]{6,64}$' } }, required: ['sid', 'id', 'sub'] };
  static paymentCustomersQuery = { type: 'object', additionalProperties: false, properties: { email: { type: 'string', maxLength: 254 }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static paymentPayoutsQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  /** Capture of an authorised payment: the browser sends one idempotency key per dialog, like a refund. */
  static paymentCapture = Schemas.body(['idempotencyKey'], { amount: { type: 'integer', minimum: 1, maximum: 99999999 }, idempotencyKey: { type: 'string', pattern: '^[A-Za-z0-9._:-]{8,255}$' } });
  static paymentsQuery = { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['pending', 'processing', 'requires_capture', 'succeeded', 'canceled', 'partially_refunded', 'refunded'] }, customer: Schemas.paymentCustomerId, email: { type: 'string', maxLength: 254 }, currency: { type: 'string', pattern: '^[A-Za-z]{3}$' }, minAmount: { type: 'string', pattern: '^[0-9]{1,9}$' }, maxAmount: { type: 'string', pattern: '^[0-9]{1,9}$' }, from: { type: 'string', maxLength: 40 }, to: { type: 'string', maxLength: 40 }, metaKey: { type: 'string', pattern: '^[A-Za-z0-9_.-]{1,40}$' }, metaValue: { type: 'string', maxLength: 500 }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static paymentRefund = Schemas.body(['idempotencyKey'], { amount: { type: 'integer', minimum: 1, maximum: 99999999 }, reason: { type: 'string', enum: ['duplicate', 'fraudulent', 'requested_by_customer'] }, idempotencyKey: { type: 'string', pattern: '^[A-Za-z0-9._:-]{8,255}$' } });
  static paymentDisputeParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: '^(dp|du)_[A-Za-z0-9]{6,64}$' } }, required: ['sid', 'id'] };
  static paymentDisputesQuery = { type: 'object', additionalProperties: false, properties: { status: { type: 'string', pattern: '^[a-z_]{2,40}$' }, open: { type: 'string', enum: ['true', 'false'] }, payment: Schemas.paymentId, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static paymentDisputeEvidence = Schemas.body(['evidence'], { evidence: { type: 'object', minProperties: 1, maxProperties: 18, additionalProperties: { type: 'string', maxLength: 20000 } }, submit: { type: 'boolean' } });
  static paymentEventsQuery = { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static flagsQuery = {
    type: 'object', additionalProperties: false,
    properties: {
      q: { type: 'string', maxLength: 120 }, tag: { type: 'string', maxLength: 40 }, kind: { type: 'string', enum: ['boolean', 'string', 'number', 'json'] }, archived: { type: 'string', enum: ['true', 'false'] }, stale: { type: 'string', enum: ['true'] },
      limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor,
    },
  };
  static flagsSegmentsQuery = { type: 'object', additionalProperties: false, properties: { q: { type: 'string', minLength: 1, maxLength: 120 }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$' }, cursor: Schemas.cursor } };
  static flagsSegmentRules = { type: 'array', maxItems: 100, items: { type: 'object', additionalProperties: false, required: ['id', 'match'], properties: { id: { type: 'string', pattern: '^[a-z0-9][a-z0-9_-]{0,39}$' }, name: { type: 'string', maxLength: 120 }, match: { type: 'object' } } } };
  static flagsSegmentCreate = Schemas.body(['key'], { key: { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 }, description: { type: 'string', maxLength: 500 }, rules: Schemas.flagsSegmentRules });
  static flagsSegmentPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { description: { type: 'string', maxLength: 500 }, rules: Schemas.flagsSegmentRules } };
  static flagsPrerequisites = { type: 'array', maxItems: 10, items: { type: 'object', additionalProperties: false, required: ['flagKey'], properties: { flagKey: { type: 'string', maxLength: 80 }, variation: { type: 'string', pattern: '^[a-z0-9][a-z0-9_-]{0,39}$' } } } };
  static flagsChangesQuery = { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['pending', 'approved', 'rejected', 'expired'] }, key: { type: 'string', maxLength: 80 }, segment: { type: 'string', maxLength: 80 }, limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor } };
  static flagsChangeParams = { type: 'object', properties: { sid: Schemas.sid, id: { type: 'string', pattern: Ids.pattern('chg') } }, required: ['sid', 'id'] };
  static flagsReject = { type: 'object', additionalProperties: false, properties: { note: { type: 'string', maxLength: 500 } } };
  static flagsEnv = { type: 'string', pattern: '^[a-z][a-z0-9-]{0,31}$' };
  static flagsCreate = Schemas.body(['key', 'kind'], { key: { type: 'string', pattern: '^[a-z0-9]+([.\\-_][a-z0-9]+)*$', maxLength: 80 }, kind: { type: 'string', enum: ['boolean', 'string', 'number', 'json'] }, description: { type: 'string', maxLength: 500 }, tags: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 40 } }, value: {}, offValue: {}, enabled: { type: 'boolean' }, prerequisites: Schemas.flagsPrerequisites });
  static flagsPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { description: { type: 'string', maxLength: 500 }, tags: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 40 } }, archived: { type: 'boolean' }, reshuffle: { type: 'boolean' }, prerequisites: Schemas.flagsPrerequisites } };
  static flagsEnvPatch = { type: 'object', additionalProperties: false, minProperties: 1, properties: { enabled: { type: 'boolean' }, value: {}, offValue: {}, percentage: { type: 'integer', minimum: 0, maximum: 100 }, rules: { type: 'array', maxItems: 100 }, variations: { type: 'array', maxItems: 10, items: { type: 'object', additionalProperties: false, required: ['key', 'value', 'weight'], properties: { key: { type: 'string', pattern: '^[a-z0-9][a-z0-9_-]{0,39}$' }, value: {}, weight: { type: 'integer', minimum: 0, maximum: 100 } } } } } };
  static flagsEvaluate = Schemas.body(['env'], { env: Schemas.flagsEnv, context: { type: 'object', additionalProperties: false, properties: { userId: { type: 'string', maxLength: 128 }, email: { type: 'string', maxLength: 254 }, attrs: { type: 'object', maxProperties: 32, additionalProperties: { type: 'string', maxLength: 128 } } } }, keys: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 80 } } });
  static paging = { type: 'object', additionalProperties: true, properties: { limit: { type: 'string', pattern: '^([1-9]|[1-9][0-9]|100)$' }, cursor: Schemas.cursor, status: { type: 'string', maxLength: 20 }, email: { type: 'string', maxLength: 254 }, action: { type: 'string', maxLength: 60 } } };
}
