import { NotifyClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';

/** Bulk retry of failed messages; the console records how many notify re-queued. */
export const POST = jsonRoute({
  auth: 'admin', params: Schemas.serviceParams, body: Schemas.notifyRetryMany,
  handler: async (context) => {
    const output = await context.runtime.clients.get(context.params.sid, NotifyClient).retryMany(context.body as { status: 'failed' });
    record(context, 'atc-notify.message.retry_many', null, { service: context.params.sid, template: context.body.template ?? null, since: context.body.since ?? null, retried: (output as JsonObject)?.retried ?? null });
    return output;
  },
});
