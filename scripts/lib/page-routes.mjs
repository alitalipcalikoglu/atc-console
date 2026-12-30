/**
 * Every page of the console, read from the file system, with what the browser run needs to open it.
 * A route without an entry here, or an entry without a route, fails the run and `npm test`.
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export class PageRoutes {
  static ROOT = fileURLToPath(new URL('../../src/routes', import.meta.url));

  /**
   * `path` is the route with its parameters filled in (`[sid]` is always the service's own id).
   * `empty: false` / `fail: false` say the page shows no list of its own / loads nothing, so there is
   * no `Empty` / `ErrorBox` to look for. `emptyServices`: nothing to list means no service is configured.
   * @type {Record<string, { path?: string, empty?: false, fail?: false, emptyServices?: true }>}
   */
  static TABLE = {
    '/': { emptyServices: true },
    '/about': {},
    '/account': { empty: false, },
    '/admins': { empty: false, },
    '/atc-audit/[sid]': {},
    '/atc-audit/[sid]/events/[id]': { path: '/atc-audit/atc-audit/events/item_1', empty: false, },
    '/atc-audit/[sid]/retention': {},
    '/atc-auth/[sid]': {},
    '/atc-auth/[sid]/users/[id]': { path: '/atc-auth/atc-auth/users/item_1' },
    '/atc-backup/[sid]': {},
    '/atc-backup/[sid]/backups/[id]': { path: '/atc-backup/atc-backup/backups/bk_mv8abcde0123456789abcdef', empty: false, },
    '/atc-content/[sid]': {},
    '/atc-content/[sid]/namespaces/[id]': { path: '/atc-content/atc-content/namespaces/item_1' },
    '/atc-content/[sid]/reviews': {},
    '/atc-export/[sid]': {},
    '/atc-export/[sid]/exports/[id]': { path: '/atc-export/atc-export/exports/exp_mv8abcde0123456789abcdef', empty: false, },
    '/atc-export/[sid]/schedules': {},
    '/atc-flags/[sid]': {},
    '/atc-flags/[sid]/changes': {},
    '/atc-flags/[sid]/flags/[id]': { path: '/atc-flags/atc-flags/flags/item_1' },
    '/atc-flags/[sid]/segments': {},
    '/atc-gateway/[sid]': {},
    '/atc-geo/[sid]': {},
    '/atc-geo/[sid]/collections/[id]': { path: '/atc-geo/atc-geo/collections/item_1' },
    '/atc-geo/[sid]/reference': {},
    '/atc-media/[sid]': {},
    '/atc-media/[sid]/dead-events': {},
    '/atc-media/[sid]/files/[id]': { path: '/atc-media/atc-media/files/item_1' },
    '/atc-media/[sid]/quarantine': {},
    '/atc-notify/[sid]': {},
    '/atc-notify/[sid]/dead-events': {},
    '/atc-notify/[sid]/messages/[id]': { path: '/atc-notify/atc-notify/messages/item_1', empty: false, },
    '/atc-notify/[sid]/suppressions': {},
    '/atc-notify/[sid]/templates': {},
    '/atc-payments/[sid]': {},
    '/atc-payments/[sid]/customers': {},
    '/atc-payments/[sid]/customers/[id]': { path: '/atc-payments/atc-payments/customers/cst_mv8abcde0123456789abcdef' },
    '/atc-payments/[sid]/dead-events': {},
    '/atc-payments/[sid]/disputes': {},
    '/atc-payments/[sid]/ledger': {},
    '/atc-payments/[sid]/payments/[id]': { path: '/atc-payments/atc-payments/payments/pay_mv8abcde0123456789abcdef' },
    '/atc-payments/[sid]/payouts': {},
    '/atc-queue/[sid]': {},
    '/atc-queue/[sid]/queues/[id]': { path: '/atc-queue/atc-queue/queues/item_1' },
    '/atc-ratelimit/[sid]': {},
    '/atc-ratelimit/[sid]/policies/[id]': { path: '/atc-ratelimit/atc-ratelimit/policies/item_1' },
    '/atc-render/[sid]': {},
    '/atc-render/[sid]/renders': {},
    '/atc-render/[sid]/renders/[id]': { path: '/atc-render/atc-render/renders/rnd_mv8abcde0123456789abcdef', empty: false, },
    '/atc-render/[sid]/templates/[id]': { path: '/atc-render/atc-render/templates/invoice', empty: false, },
    '/atc-scheduler/[sid]': {},
    '/atc-scheduler/[sid]/jobs/[id]': { path: '/atc-scheduler/atc-scheduler/jobs/item_1' },
    '/atc-scheduler/[sid]/runs/[id]': { path: '/atc-scheduler/atc-scheduler/runs/item_1' },
    '/atc-search/[sid]': {},
    '/atc-search/[sid]/indexes/[id]': { path: '/atc-search/atc-search/indexes/item_1' },
    '/atc-shortlink/[sid]': {},
    '/atc-shortlink/[sid]/links/[id]': { path: '/atc-shortlink/atc-shortlink/links/item_1', empty: false },
    '/atc-status/[sid]': {},
    '/atc-status/[sid]/maintenance': {},
    '/atc-status/[sid]/monitors/[id]': { path: '/atc-status/atc-status/monitors/shop-health' },
    '/atc-webhook-out/[sid]': {},
    '/atc-webhook-out/[sid]/deliveries/[id]': { path: '/atc-webhook-out/atc-webhook-out/deliveries/item_1' },
    '/atc-webhook-out/[sid]/events/[id]': { path: '/atc-webhook-out/atc-webhook-out/events/item_1' },
    '/atc-webhook-out/[sid]/subscriptions/[id]': { path: '/atc-webhook-out/atc-webhook-out/subscriptions/item_1' },
    '/audit': {},
    '/docs': {},
    '/login': { empty: false, fail: false, },
  };

  /** Route ids as the file system has them, without the layout groups. @param {string} [dir] @param {string} [prefix] @returns {string[]} */
  static discover(dir = PageRoutes.ROOT, prefix = '') {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory()) return PageRoutes.discover(`${dir}/${entry.name}`, entry.name.startsWith('(') ? prefix : `${prefix}/${entry.name}`);
      return entry.name === '+page.svelte' ? [prefix || '/'] : [];
    }).sort();
  }

  /** @param {string} route */
  static path(route) {
    const own = PageRoutes.TABLE[route]?.path;
    return own ?? route.replace('[sid]', route.split('/')[1]);
  }
}
