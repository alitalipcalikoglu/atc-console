import { PaymentsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.paymentEventsQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, PaymentsClient).events({ limit: number(query.limit) ?? 20, cursor: text(query.cursor) }) });
