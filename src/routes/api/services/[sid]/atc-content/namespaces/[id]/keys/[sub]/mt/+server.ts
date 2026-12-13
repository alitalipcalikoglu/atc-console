import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
// Outbound at the service (the key's default value goes to its MT hook). 201 = value added, 200 = changed or unchanged.
export const POST = jsonRoute({ auth: 'admin', params: Schemas.contentKeyParams, body: Schemas.contentMt, handler: async (context) => { const { status, data } = await context.runtime.clients.get(context.params.sid, ContentClient).translate(context.params.id, context.params.sub, context.body); record(context, 'atc-content.translation.mt', `${context.params.id}/${context.params.sub}`, { service: context.params.sid, target: context.body.target, overwrite: context.body.overwrite === true }); return Response.json(data, { status }); } });
