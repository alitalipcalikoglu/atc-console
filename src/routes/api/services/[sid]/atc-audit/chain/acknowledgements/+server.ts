import { AuditClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.auditAcknowledge, status: 201, handler: async (context) => { const { seq, reason } = context.body as { seq: number; reason: string }; const output = await context.runtime.clients.get(context.params.sid, AuditClient).acknowledge({ seq, reason }); record(context, 'atc-audit.chain.acknowledge', context.params.sid, { service: context.params.sid, seq, reason }); return output; } });
