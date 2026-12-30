/**
 * What the console logs of an error that ended a page or remote request. It replaces SvelteKit's own
 * report, which writes stacks and validation issues to stderr as they are: with other people's data
 * and link tokens in them, and outside the structured log.
 */
export class RequestErrorLog {
  /**
   * Expected outcomes (`app`: thrown with `error()`, `framework`: a 404 or 405) are not logged. A failed
   * validation is logged without what was sent.
   * @param {Pick<import('@atc-web/atc-service-core/log').ConsoleLogger, 'warn'|'error'>} log
   * @param {{ kind: string, error: unknown, issues?: unknown[], event: { route: { id: string|null }, request: { method: string }, locals: { requestId?: string } } }} input
   */
  static record(log, { kind, error, issues, event }) {
    const where = { method: event.request.method, route: event.route.id ?? '(no route)', requestId: event.locals.requestId };
    if (kind === 'unknown') log.error({ err: error, ...where }, 'request failed');
    else if (kind === 'validation') log.warn({ issues: issues?.length ?? 0, ...where }, 'request arguments refused');
  }
}
