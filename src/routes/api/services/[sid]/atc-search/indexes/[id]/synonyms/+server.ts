import { SearchClient, Schemas } from '#lib/server/m4-contract.js';
import { DOCUMENT_BODY_LIMIT } from '#lib/server/api.js';
import { jsonRoute, record } from '#lib/server/m4.js';
// Replaces the whole list; the audit entry keeps the counts, never the words.
export const PUT = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.searchSynonyms, bodyLimit: DOCUMENT_BODY_LIMIT, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, SearchClient).setSynonyms(context.params.id, context.body.groups); record(context, 'atc-search.index.synonyms', context.params.id, { service: context.params.sid, groups: context.body.groups.length }); return output; } });
