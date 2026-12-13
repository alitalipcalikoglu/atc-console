import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, record } from '#lib/server/m4.js';
const query = { type: 'object', properties: { ttl: { type: 'string', pattern: '^[0-9]{1,7}$' } } };
// A signed URL opens a private file to whoever holds it: administrators only, and every minting is logged.
export const POST = jsonRoute({
  auth: 'admin', params: Schemas.serviceIdParams, query,
  handler: async (context) => {
    const ttl = number(context.query.ttl);
    const output = await context.runtime.clients.get(context.params.sid, MediaClient).urls(context.params.id, ttl);
    record(context, 'atc-media.file.urls', context.params.id, { service: context.params.sid, ttl: ttl ?? null });
    return output;
  },
});

