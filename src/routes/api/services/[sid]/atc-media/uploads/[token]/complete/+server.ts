import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, text, type JsonObject } from '#lib/server/m4.js';

/** Assembles the session's chunks into a file; audited like a direct upload, under the file it created. */
export const POST = jsonRoute({
  auth: 'admin', params: Schemas.mediaUploadParams, query: Schemas.mediaCompleteQuery, status: 201,
  handler: async (context) => {
    const output = await context.runtime.clients.get(context.params.sid, MediaClient).completeUpload(context.params.token, text(context.query.name)) as JsonObject;
    const file = output?.file as JsonObject | undefined;
    record(context, 'atc-media.file.upload', (file?.id as string | undefined) ?? null, { service: context.params.sid, name: file?.name, size: file?.size, tags: file?.tags, chunked: true });
    return output;
  },
});
