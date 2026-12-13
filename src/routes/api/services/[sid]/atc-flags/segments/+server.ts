import { FlagsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.flagsSegmentsQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, FlagsClient).segments(query as JsonObject) });
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.flagsSegmentCreate, status: 201, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, FlagsClient).createSegment(context.body); record(context, 'atc-flags.segment.create', context.body.key, { service: context.params.sid, rules: context.body.rules?.length ?? 0 }); return output; } });
