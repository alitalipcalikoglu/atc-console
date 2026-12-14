import { jsonRoute } from '#lib/server/m4.js';

/** The console's own database: size, log size and the last checkpoint. Signed-in accounts only; the public probes are /health and /ready. */
export const GET = jsonRoute({
  auth: 'session',
  handler: ({ runtime }) => ({ status: 'ok', version: runtime.version, database: runtime.dbHealth.report() }),
});
