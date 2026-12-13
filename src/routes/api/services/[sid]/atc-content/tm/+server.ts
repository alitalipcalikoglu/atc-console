import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.contentTmQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, ContentClient).memory({ q: text(query.q), source: text(query.source), target: text(query.target), limit: number(query.limit) }) });
