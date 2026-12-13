import { Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, type JsonObject } from '#lib/server/m4.js';

export const GET = jsonRoute({
  auth: 'session', params: Schemas.serviceParams,
  handler: async ({ runtime, params }) => {
    const client = runtime.clients.any(params.sid) as JsonObject;
    const [status, summary] = await Promise.all([client.status(), client.summary().catch((error: Error) => ({ error: error.message }))]);
    return { ...status, summary };
  },
});
