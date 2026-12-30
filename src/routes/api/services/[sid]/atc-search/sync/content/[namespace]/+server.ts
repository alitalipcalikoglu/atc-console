import { Schemas, SearchClient } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.searchSyncParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, SearchClient).syncContent(context.params.namespace) as JsonObject; record(context, 'atc-search.content.sync', context.params.namespace, { service: context.params.sid, release: output.release, indexed: output.indexed, removed: output.removed }); return output; } });
