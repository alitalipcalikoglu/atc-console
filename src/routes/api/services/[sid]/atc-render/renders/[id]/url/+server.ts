import { RenderClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';

// A freshly signed, short-lived media URL for a job whose PDF is kept in atc-media. Admins only, like the
// download: the document can hold personal data, and every signing is recorded.
export const GET = jsonRoute({
  auth: 'admin',
  params: Schemas.renderJobParams,
  handler: async (context) => {
    const output = await context.runtime.clients.get(context.params.sid, RenderClient).renderUrl(context.params.id);
    record(context, 'atc-render.job.url', context.params.id, { service: context.params.sid });
    return output;
  },
});
