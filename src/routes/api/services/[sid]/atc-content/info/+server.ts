import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute } from '#lib/server/m4.js';
// Only the capability list, so the pages can show what depends on optional wiring (machine translation); an unreachable or older service answers an empty list.
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, handler: async ({ runtime, params }) => { const info = await runtime.clients.get(params.sid, ContentClient).info(); const capabilities = info.ok && Array.isArray(info.data.capabilities) ? info.data.capabilities.filter((c: unknown) => typeof c === 'string') : []; return { capabilities }; } });
