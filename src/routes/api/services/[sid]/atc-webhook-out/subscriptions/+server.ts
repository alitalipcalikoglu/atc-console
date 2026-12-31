import { Schemas, WebhookOutClient } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.webhookQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, WebhookOutClient).listSubscriptions(query as JsonObject) });
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.webhookCreate, bodyLimit: BodyLimits.WEBHOOK, status: 201, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, WebhookOutClient).createSubscription(context.body); record(context, 'atc-webhook-out.subscription.create', context.body.name, { service: context.params.sid, url: context.body.url, events: context.body.events }); return output; } });

