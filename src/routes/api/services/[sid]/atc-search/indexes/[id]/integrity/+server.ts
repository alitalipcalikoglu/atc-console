import { Schemas, SearchClient } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, handler: async (context) => { const output: JsonObject = await context.runtime.clients.get(context.params.sid, SearchClient).integrity(context.params.id); record(context, 'atc-search.index.integrity', context.params.id, { service: context.params.sid, status: output?.status ?? null }); return output; } });
