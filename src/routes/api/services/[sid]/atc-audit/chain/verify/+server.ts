import { AuditClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, record, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.auditQuery, handler: async (context) => { const output: JsonObject = await context.runtime.clients.get(context.params.sid, AuditClient).verify({ fromSeq: number(context.query.fromSeq), toSeq: number(context.query.toSeq) }); record(context, 'atc-audit.chain.verify', context.params.sid, { service: context.params.sid, ok: output?.ok, checked: output?.checked, firstBroken: output?.firstBroken ?? null }); return output; } });

