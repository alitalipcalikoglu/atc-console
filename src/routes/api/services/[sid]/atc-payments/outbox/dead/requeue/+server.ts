import { PaymentsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, requeueMeta } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.requeueDead, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, PaymentsClient).requeueDead(context.body); record(context, 'atc-payments.outbox.requeue', context.params.sid, requeueMeta(context, output)); return output; } });
