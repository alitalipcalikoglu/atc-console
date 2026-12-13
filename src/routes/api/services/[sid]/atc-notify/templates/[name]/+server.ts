import { NotifyClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';

export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceNameParams, handler: ({ runtime, params }) => runtime.clients.get(params.sid, NotifyClient).getTemplate(params.name) });

export const PATCH = jsonRoute({
  auth: 'admin', params: Schemas.serviceNameParams, body: Schemas.notifyTemplatePatch,
  handler: async (context) => {
    const output = await context.runtime.clients.get(context.params.sid, NotifyClient).updateTemplate(context.params.name, context.body);
    record(context, 'atc-notify.template.update', context.params.name, { service: context.params.sid, fields: Object.keys(context.body) });
    return output;
  },
});

export const DELETE = jsonRoute({
  auth: 'admin', params: Schemas.serviceNameParams, status: 204,
  handler: async (context) => {
    await context.runtime.clients.get(context.params.sid, NotifyClient).deleteTemplate(context.params.name);
    record(context, 'atc-notify.template.delete', context.params.name, { service: context.params.sid });
  },
});
