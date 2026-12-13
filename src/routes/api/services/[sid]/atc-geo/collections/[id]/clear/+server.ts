import { GeoClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, handler: async (context) => { const output: JsonObject = await context.runtime.clients.get(context.params.sid, GeoClient).clearCollection(context.params.id); record(context, 'atc-geo.collection.clear', context.params.id, { service: context.params.sid, removed: output?.removed ?? null }); return output; } });

