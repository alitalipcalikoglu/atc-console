import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.contentKeyParams, query: Schemas.contentPageQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, ContentClient).history(params.id, params.sub, { locale: text(query.locale), limit: number(query.limit), cursor: text(query.cursor) }) });
