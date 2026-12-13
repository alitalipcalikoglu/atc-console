import { SearchClient, Schemas } from '#lib/server/m4-contract.js';
import { DOCUMENT_BODY_LIMIT } from '#lib/server/api.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const PUT = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.searchStopwords, bodyLimit: DOCUMENT_BODY_LIMIT, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, SearchClient).setStopwords(context.params.id, context.body.words); record(context, 'atc-search.index.stopwords', context.params.id, { service: context.params.sid, words: context.body.words.length }); return output; } });
