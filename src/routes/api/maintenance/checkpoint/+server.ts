import { ConsoleError } from '#lib/server/m4-contract.js';
import { AuthRequest } from '#lib/server/auth.js';
import { DbHealth } from '../../../../db-health.js';
import { jsonRoute, record } from '#lib/server/m4.js';

/** Folds the console database's write-ahead log back in and truncates it. Only an account that is not limited to some services may run it. */
export const POST = jsonRoute({
  auth: 'admin',
  handler: (context) => {
    if (AuthRequest.scope(context.admin)) throw new ConsoleError('FORBIDDEN', 'an account limited to some services cannot maintain the console database');
    const result = context.runtime.dbHealth.checkpoint();
    record(context, DbHealth.ACTION, null, result);
    return { ...result, database: context.runtime.dbHealth.report() };
  },
});
