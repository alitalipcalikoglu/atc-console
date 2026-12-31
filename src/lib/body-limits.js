/**
 * JSON body caps of the console's routes that take more than the general 64 KiB, each the target
 * service's own default `BODY_LIMIT` for that call. The routes enforce them and the pages that upload
 * in batches split by them.
 */
export class BodyLimits {
  static KIB = 1024;
  static MIB = 1024 * 1024;
  /** atc-search: documents and synonym groups. Also the stop-word list and a search. */
  static SEARCH = 8 * BodyLimits.MIB;
  /** atc-geo: a place upload. */
  static GEO = 2 * BodyLimits.MIB;
  /** atc-shortlink: `POST /v1/links/batch` (its other routes take 16 KiB). */
  static SHORTLINK_BATCH = 2 * BodyLimits.MIB;
  /** atc-render: layouts, sample data and render data. */
  static RENDER = 4 * BodyLimits.MIB;
  /** atc-content: key values and review decisions. */
  static CONTENT = BodyLimits.MIB;
  /** A locale file: above the service's default, which then refuses it itself unless its operator raised it. */
  static CONTENT_IMPORT = 2 * BodyLimits.MIB;
  /** atc-webhook-out: subscriptions (headers and filter values). */
  static WEBHOOK = 128 * BodyLimits.KIB;
  /** atc-payments: dispute evidence. */
  static PAYMENTS = 256 * BodyLimits.KIB;
  /** atc-queue: one message of the default `MAX_MESSAGE_BYTES` with its envelope. */
  static QUEUE_MESSAGE = 320 * BodyLimits.KIB;
  /** atc-status: a post-mortem. */
  static POSTMORTEM = 128 * BodyLimits.KIB;
}
