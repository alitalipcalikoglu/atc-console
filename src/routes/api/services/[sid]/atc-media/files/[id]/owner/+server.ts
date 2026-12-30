import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
/** The end user's id stays out of the console log; atc-media's own audit event names it. */
export const PUT = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.mediaOwner, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, MediaClient).assignOwner(context.params.id, context.body) as JsonObject; record(context, 'atc-media.file.assign', context.params.id, { service: context.params.sid, owner: output.file?.owner, assigned: context.body.endUser !== null }); return output; } });
