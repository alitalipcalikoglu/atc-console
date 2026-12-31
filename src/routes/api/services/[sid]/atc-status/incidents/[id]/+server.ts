import { StatusClient, Schemas } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute, record } from '#lib/server/m4.js';
// The post-mortem is public text up to 20 000 characters; like the service, this route takes up to 128 KiB.
export const PATCH = jsonRoute({ auth: 'admin', params: Schemas.statusIncidentParams, body: Schemas.statusPostmortem, bodyLimit: BodyLimits.POSTMORTEM, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, StatusClient).setPostmortem(context.params.id, context.body.postmortem); record(context, 'atc-status.incident.postmortem', context.params.id, { service: context.params.sid, length: context.body.postmortem?.length ?? 0 }); return output; } });
