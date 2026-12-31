import { ConsoleError, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';

const body = Schemas.body(['polling'], { polling: Schemas.body(['enabled', 'intervalSec'], { enabled: { type: 'boolean' }, intervalSec: { type: 'integer', minimum: 5, maximum: 3600 } }) });

export const PATCH = jsonRoute({
  auth: 'admin', params: Schemas.serviceParams, body,
  handler: (context) => {
    const { runtime, params } = context;
    if (!runtime.registry.get(params.sid)) throw new ConsoleError('NOT_FOUND', `unknown service "${params.sid}"`);
    // Stored first: a write that fails leaves the running value as it was.
    runtime.serviceSettings.savePolling(params.sid, context.body.polling);
    runtime.registry.updatePolling(params.sid, context.body.polling);
    record(context, 'service.settings.update', params.sid, { service: params.sid, polling: context.body.polling });
    return { service: runtime.registry.describe().find((service) => service.id === params.sid) };
  },
});
