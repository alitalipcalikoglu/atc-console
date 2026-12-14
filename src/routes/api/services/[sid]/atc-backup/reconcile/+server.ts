import { BackupClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, BackupClient).reconcile() as JsonObject; record(context, 'atc-backup.copies.reconcile', context.params.sid, { checked: output.checked, requeued: output.requeued, orphans: output.orphans }); return output; } });
