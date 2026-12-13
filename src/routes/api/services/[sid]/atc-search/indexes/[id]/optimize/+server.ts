import { Schemas, SearchClient } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
// Admin at the service too: it holds the write lock for the whole run, so it is audited here as well.
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, handler: async (context) => { const output: JsonObject = await context.runtime.clients.get(context.params.sid, SearchClient).optimize(context.params.id); record(context, 'atc-search.index.optimize', context.params.id, { service: context.params.sid, durationMs: output?.durationMs ?? null }); return output; } });
