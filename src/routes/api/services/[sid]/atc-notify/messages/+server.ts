import { NotifyClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, record, text, type JsonObject } from '#lib/server/m4.js';

export const GET = jsonRoute({
  auth: 'session', params: Schemas.serviceParams, query: Schemas.notifyMessagesQuery,
  handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, NotifyClient).listMessages({
    status: text(query.status), template: text(query.template), to: text(query.to), from: text(query.from), to_date: text(query.to_date), limit: number(query.limit), cursor: text(query.cursor),
  }),
});

export const POST = jsonRoute({
  auth: 'admin', params: Schemas.serviceParams, body: { type: 'object' }, status: 202,
  handler: async (context) => {
    // An admin's manual send is operational mail: it must reach an address that unsubscribed from other mail or complained.
    const output = await context.runtime.clients.get(context.params.sid, NotifyClient).send({ ...context.body, transactional: true });
    record(context, 'atc-notify.message.send', (output as JsonObject)?.id ?? null, { service: context.params.sid, channel: context.body.channel, template: context.body.template, to: context.body.to });
    return output;
  },
});
