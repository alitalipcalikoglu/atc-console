import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.contentReviewsQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, ContentClient).reviews({ assignee: text(query.assignee), state: text(query.state), namespace: text(query.namespace), limit: number(query.limit), cursor: text(query.cursor) }) });
