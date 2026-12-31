import { Schemas, SearchClient } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute, number, record, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceIdParams, query: Schemas.searchBrowseQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, SearchClient).browse(params.id, {
  limit: number(query.limit), cursor: text(query.cursor), q: text(query.q), facets: text(query.facets),
  filters: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string | string[]] => entry[0].startsWith('filter.') && entry[1] !== undefined)),
}) });
export const PUT = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.searchUpsert, bodyLimit: BodyLimits.SEARCH, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, SearchClient).upsert(context.params.id, context.body.documents); record(context, 'atc-search.documents.upsert', context.params.id, { service: context.params.sid, count: context.body.documents.length }); return output; } });

