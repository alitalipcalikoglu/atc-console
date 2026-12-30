import { Schemas, WebhookOutClient } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceIdParams, handler: async ({ runtime, params }) => { const client = runtime.clients.get(params.sid, WebhookOutClient); const [subscription, deliveries] = await Promise.all([client.getSubscription(params.id), client.deliveries({ subscription: params.id, limit: 20 })]); return { ...(subscription as object), deliveries: (deliveries as JsonObject).items, deliveriesNextCursor: (deliveries as JsonObject).nextCursor }; } });
// The log keeps the kind of a credential and the names of custom headers, never their values. `authDropped`
// and `headersDropped` say the url moved to another origin and what was stored for the old one went with it.
const redact = (patch: JsonObject) => ({
  ...patch,
  ...('auth' in patch ? { auth: patch.auth ? { type: (patch.auth as JsonObject).type } : null } : {}),
  ...('headers' in patch ? { headers: Object.keys(patch.headers as JsonObject) } : {}),
});
export const PATCH = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.webhookPatch, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, WebhookOutClient).patchSubscription(context.params.id, context.body) as JsonObject; record(context, 'atc-webhook-out.subscription.update', context.params.id, { service: context.params.sid, patch: redact(context.body), ...(output?.authDropped ? { authDropped: true } : {}), ...(output?.headersDropped?.length ? { headersDropped: output.headersDropped } : {}) }); return output; } });
export const DELETE = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, status: 204, handler: async (context) => { await context.runtime.clients.get(context.params.sid, WebhookOutClient).deleteSubscription(context.params.id); record(context, 'atc-webhook-out.subscription.delete', context.params.id, { service: context.params.sid }); } });

