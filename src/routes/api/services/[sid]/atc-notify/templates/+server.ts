import { NotifyClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';

export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, handler: ({ runtime, params }) => runtime.clients.get(params.sid, NotifyClient).templates() });

export const POST = jsonRoute({
  auth: 'admin', params: Schemas.serviceParams, body: Schemas.notifyTemplateCreate, status: 201,
  handler: async (context) => {
    const output = await context.runtime.clients.get(context.params.sid, NotifyClient).createTemplate(context.body);
    record(context, 'atc-notify.template.create', String(context.body.name), { service: context.params.sid, description: context.body.description });
    return output;
  },
});
