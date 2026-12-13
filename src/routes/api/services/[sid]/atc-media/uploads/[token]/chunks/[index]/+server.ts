import { MediaClient, Schemas } from '#lib/server/m4-contract.js';
import { CONSOLE_UPLOAD_LIMIT_BYTES, specialRoute, UploadStream, uploadTooLarge } from '#lib/server/m5.js';

/** One chunk of a session, streamed through like a direct upload; media checks its length against the session's plan. */
export const PUT = specialRoute({
  auth: 'admin',
  params: Schemas.mediaChunkParams,
  handler: async (context) => {
    const contentLength = context.event.request.headers.get('content-length') ?? undefined;
    if (contentLength && Number(contentLength) > CONSOLE_UPLOAD_LIMIT_BYTES) throw uploadTooLarge();
    const upload = UploadStream.limit(context.event.request.body);
    const signal = AbortSignal.any([context.event.request.signal, upload.signal]);
    const client = context.runtime.clients.get(context.params.sid, MediaClient);
    try {
      const output = await client.putChunk(context.params.token, Number(context.params.index), upload.body, {
        contentLength,
        sha256: context.event.request.headers.get('x-chunk-sha256') ?? undefined,
      }, signal);
      return Response.json(output);
    } catch (error) {
      if (upload.exceeded) throw uploadTooLarge();
      throw error;
    }
  },
});
