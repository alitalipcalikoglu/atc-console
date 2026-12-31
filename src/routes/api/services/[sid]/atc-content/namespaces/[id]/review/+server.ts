import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.contentReview, bodyLimit: BodyLimits.CONTENT, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, ContentClient).review(context.params.id, context.body) as JsonObject; record(context, 'atc-content.value.review', context.params.id, { service: context.params.sid, decision: context.body.decision, updated: output?.updated, skipped: output?.skipped?.length }); return output; } });
