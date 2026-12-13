import { RateLimitClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const DELETE = jsonRoute({ auth: 'admin', params: Schemas.rlSubjectParams, status: 204, handler: async (context) => { await context.runtime.clients.get(context.params.sid, RateLimitClient).deleteBlock(context.params.id, context.params.sub); record(context, 'atc-ratelimit.block.delete', context.params.sub, { service: context.params.sid, policy: context.params.id }); } });
