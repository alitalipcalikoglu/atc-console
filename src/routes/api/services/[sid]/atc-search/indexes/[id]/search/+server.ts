import { Schemas, SearchClient } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'session', params: Schemas.serviceIdParams, body: Schemas.searchBody, bodyLimit: BodyLimits.SEARCH, handler: ({ runtime, params, body }) => runtime.clients.get(params.sid, SearchClient).search(params.id, body ?? {}) });

