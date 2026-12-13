import { GeoClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.geoPlacesSearchQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, GeoClient).searchPlaces(query as Parameters<GeoClient['searchPlaces']>[0]) });
