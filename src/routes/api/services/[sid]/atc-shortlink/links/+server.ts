import { Schemas, ShortlinkClient } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
// The log names the options a link was created with, never the password.
const OPTIONS = ['utm', 'utmParams', 'targets', 'domain', 'interstitial', 'webhookUrl'];
export const GET = jsonRoute({ auth: 'session', params: Schemas.serviceParams, query: Schemas.shortlinkQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, ShortlinkClient).listLinks(query as Record<string, string | undefined>) });
// 201 for a new link; 200 with `deduplicated: true` when `dedupe` matched an active link, which is returned unchanged.
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, body: Schemas.shortlinkCreate, handler: async (context) => { const { status, data } = await context.runtime.clients.get(context.params.sid, ShortlinkClient).createLink(context.body) as { status: number; data: JsonObject }; record(context, data?.deduplicated ? 'atc-shortlink.link.dedupe' : 'atc-shortlink.link.create', data?.link?.code ?? null, { service: context.params.sid, url: data?.link?.url, options: OPTIONS.filter((k) => k in context.body), passwordSet: Boolean(context.body.password) }); return Response.json(data, { status }); } });
