import { ExportClient, Schemas, ServiceError, ShortlinkClient } from '#lib/server/m4-contract.js';
import { record, text } from '#lib/server/m4.js';
import { SPECIAL_CONTENT_SECURITY_POLICY, specialRoute } from '#lib/server/m5.js';

// Fixed by the requested format; the service's own headers only contribute a file name, reduced to safe characters.
const TYPES = { csv: 'text/csv; charset=utf-8', ndjson: 'application/x-ndjson; charset=utf-8' } as const;

export const GET = specialRoute({
  auth: 'session',
  params: Schemas.serviceIdParams,
  query: Schemas.shortlinkExportQuery,
  handler: async (context) => {
    const format = text(context.query.format) === 'ndjson' ? 'ndjson' : 'csv';
    const from = text(context.query.from);
    const to = text(context.query.to);
    const downstream = await context.runtime.clients.get(context.params.sid, ShortlinkClient)
      .exportClicks(context.params.id, { format, from, to });
    if (!downstream.ok) {
      // The service's own error (INVALID_RANGE, LINK_NOT_FOUND) reaches the page with its code.
      const body = await downstream.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
      throw new ServiceError(body?.error?.message ?? `${context.params.sid} export responded ${downstream.status}`, {
        statusCode: downstream.status,
        code: body?.error?.code,
        service: context.params.sid,
      });
    }
    record(context, 'atc-shortlink.clicks.export', context.params.id, { service: context.params.sid, format, from: from ?? null, to: to ?? null });
    const fileName = ExportClient.fileName(downstream.headers.get('content-disposition'), `${context.params.id}-clicks`, format);
    return new Response(downstream.body, {
      status: 200,
      headers: {
        'content-type': TYPES[format],
        'content-disposition': `attachment; filename="${fileName}"`,
        'content-security-policy': SPECIAL_CONTENT_SECURITY_POLICY,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  },
});
