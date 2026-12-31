import { AuditClient, ExportClient, Schemas, ServiceError } from '#lib/server/m4-contract.js';
import { record, text } from '#lib/server/m4.js';
import { SPECIAL_CONTENT_SECURITY_POLICY, specialRoute } from '#lib/server/m5.js';

// Fixed by the requested format; the service's own headers only contribute a file name, reduced to safe characters.
const TYPES = { csv: 'text/csv; charset=utf-8', ndjson: 'application/x-ndjson; charset=utf-8' } as const;

export const GET = specialRoute({
  auth: 'session',
  params: Schemas.serviceParams,
  query: Schemas.auditExportQuery,
  handler: async (context) => {
    const format = text(context.query.format) === 'csv' ? 'csv' : 'ndjson';
    const downstream = await context.runtime.clients.get(context.params.sid, AuditClient)
      .export(context.query as Record<string, string | undefined>, format);
    if (!downstream.ok) {
      throw new ServiceError(`${context.params.sid} export responded ${downstream.status}`, {
        statusCode: downstream.status,
        service: context.params.sid,
      });
    }
    const { format: _format, ...filter } = context.query;
    record(context, 'atc-audit.events.export', context.params.sid, { service: context.params.sid, format, filter });
    const fileName = ExportClient.fileName(downstream.headers.get('content-disposition'), `audit-${context.params.sid}`, format);
    // With `limit` the service sends the continuation cursor as a plain header; the trailer is unreadable by fetch.
    const next = downstream.headers.get('x-next-cursor');
    const maxRows = downstream.headers.get('x-export-max-rows');
    return new Response(downstream.body, {
      status: 200,
      headers: {
        ...(next !== null ? { 'x-next-cursor': next } : {}),
        ...(maxRows !== null ? { 'x-export-max-rows': maxRows } : {}),
        'content-type': TYPES[format],
        'content-disposition': `attachment; filename="${fileName}"`,
        'content-security-policy': SPECIAL_CONTENT_SECURITY_POLICY,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  },
});
