import { NotifyClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.deadEventsQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, NotifyClient).outboxDead(query as Record<string, string>) });
