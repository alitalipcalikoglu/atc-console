import { RateLimitClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, record, text } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.rlPoliciesQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, RateLimitClient).listPolicies({ limit: number(query.limit), cursor: text(query.cursor) }) });
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.rlPolicyCreate, status: 201, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, RateLimitClient).createPolicy(context.body); record(context, 'atc-ratelimit.policy.create', context.body.name, { service: context.params.sid }); return output; } });

