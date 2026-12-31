import { RenderClient, Schemas } from '#lib/server/m4-contract.js';
import { BodyLimits } from '#lib/body-limits.js';
import { jsonRoute, record } from '#lib/server/m4.js';
import { SPECIAL_CONTENT_SECURITY_POLICY } from '#lib/server/m5.js';

// Relays the PDF of a stored version: always an attachment, sandboxed, never cached; nothing is stored at the service.
// Admin only (the render service needs its write role, and the sample data may be real).
export const POST = jsonRoute({
  auth: 'admin',
  params: Schemas.renderParams,
  body: Schemas.renderTemplatePreview, bodyLimit: BodyLimits.RENDER,
  handler: async (context) => {
    const downstream = await context.runtime.clients.get(context.params.sid, RenderClient).previewTemplate(context.params.id, context.body);
    record(context, 'atc-render.template.preview', context.params.id, { service: context.params.sid, version: context.body.version ?? null, sample: context.body.data === undefined });
    const headers = new Headers({
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${context.params.id}-preview.pdf"`,
      'content-security-policy': SPECIAL_CONTENT_SECURITY_POLICY,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    for (const name of ['content-length', 'x-render-pages', 'x-render-version']) { const v = downstream.headers.get(name); if (v && /^\d+$/.test(v)) headers.set(name, v); }
    const sample = downstream.headers.get('x-render-sample-data');
    if (sample === 'true' || sample === 'false') headers.set('x-render-sample-data', sample);
    return new Response(downstream.body, { status: 200, headers });
  },
});
