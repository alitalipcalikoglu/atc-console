import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';

/**
 * A chunked upload session the console opened through `POST …/tickets` with `totalBytes`. The ticket
 * token is media's credential for these calls; the console forwards it without its own API key and
 * only for a signed-in admin, so a token never travels further than the browser that created it.
 */
export const GET = jsonRoute({ auth: 'admin', params: Schemas.mediaUploadParams, handler: ({ runtime, params }) => runtime.clients.get(params.sid, MediaClient).uploadStatus(params.token) });

export const DELETE = jsonRoute({
  auth: 'admin', params: Schemas.mediaUploadParams, status: 204,
  handler: async (context) => {
    await context.runtime.clients.get(context.params.sid, MediaClient).abortUpload(context.params.token);
    record(context, 'atc-media.upload.abort', null, { service: context.params.sid });
  },
});
