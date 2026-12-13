import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceIdParams, handler: ({ runtime, params }) => runtime.clients.get(params.sid, MediaClient).getFile(params.id) });
export const PATCH = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, body: Schemas.mediaFilePatch, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, MediaClient).patchFile(context.params.id, context.body); record(context, 'atc-media.file.update', context.params.id, { service: context.params.sid, patch: context.body }); return output; } });
/** Soft delete by default; `?permanent=true` purges row, tags and unshared bytes at once and is audited under its own action. */
export const DELETE = jsonRoute({
  auth: 'admin', params: Schemas.serviceIdParams, query: Schemas.mediaDeleteQuery, status: 204,
  handler: async (context) => {
    const permanent = context.query.permanent === 'true';
    await context.runtime.clients.get(context.params.sid, MediaClient).deleteFile(context.params.id, permanent);
    record(context, permanent ? 'atc-media.file.purge' : 'atc-media.file.delete', context.params.id, { service: context.params.sid });
  },
});
