import { AuthRequest } from '#lib/server/auth.js';
import { Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, number, text } from '#lib/server/m4.js';
import type { AuditRow } from '../../../types.js';

/** An account limited to some services sees its own entries and the entries made on those services. */
const visibleTo = (scope: string[], adminId: string) => (row: AuditRow) => {
  if (row.admin_id === adminId) return true;
  if (!row.meta) return false;
  const service = (JSON.parse(row.meta) as { service?: unknown }).service;
  return typeof service === 'string' && scope.includes(service);
};

export const GET = jsonRoute({
  auth: 'session', query: Schemas.paging,
  handler: ({ runtime, query, admin }) => {
    const limit = number(query.limit) ?? 50;
    const page = { limit: limit + 1, beforeId: number(query.cursor), action: text(query.action) };
    const scope = AuthRequest.scope(admin);
    const rows = scope ? runtime.audit.listWhere({ ...page, limit }, visibleTo(scope, admin.id)) : runtime.audit.list(page);
    const items = rows.slice(0, limit).map((entry) => ({
      seq: entry.id, adminId: entry.admin_id, adminUsername: entry.admin_username, action: entry.action,
      target: entry.target, meta: entry.meta ? JSON.parse(entry.meta) : null, ip: entry.ip,
      at: new Date(entry.at).toISOString(),
    }));
    return { items, nextCursor: rows.length > limit ? String(items.at(-1)?.seq) : null };
  },
});
