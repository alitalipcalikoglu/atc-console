import { SchedulerClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, status: 202, handler: async (context) => { const output: JsonObject = await context.runtime.clients.get(context.params.sid, SchedulerClient).runJob(context.params.id); record(context, 'atc-scheduler.job.run', context.params.id, { service: context.params.sid, run: output?.run?.id ?? null }); return output; } });

