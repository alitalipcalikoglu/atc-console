import { ContentClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
// The service decides who may delete (the author, or an admin key); its 403 reaches the page unchanged.
export const DELETE = jsonRoute({ auth: 'admin', params: Schemas.contentCommentParams, status: 204, handler: async (context) => { await context.runtime.clients.get(context.params.sid, ContentClient).deleteComment(context.params.id, context.params.sub, context.params.third); record(context, 'atc-content.comment.delete', `${context.params.id}/${context.params.sub}`, { service: context.params.sid, comment: context.params.third }); } });
