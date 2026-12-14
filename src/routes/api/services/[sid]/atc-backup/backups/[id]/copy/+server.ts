import { BackupClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.backupParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, BackupClient).copy(context.params.id) as JsonObject; record(context, 'atc-backup.backup.copy', context.params.id, { service: context.params.sid, copy: output.backup?.copy?.status }); return output; } });
