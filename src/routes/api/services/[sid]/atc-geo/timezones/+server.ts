import { GeoClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.geoTimezonesQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, GeoClient).timezones(query as JsonObject) });

