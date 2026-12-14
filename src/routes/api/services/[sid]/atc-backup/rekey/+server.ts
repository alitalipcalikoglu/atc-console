import { BackupClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.serviceParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, BackupClient).rekey() as JsonObject; record(context, 'atc-backup.keys.rekey', context.params.sid, { keyId: output.keyId, reencrypted: output.reencrypted, skipped: output.skipped, failed: output.failed?.length ?? 0, interrupted: output.interrupted }); return output; } });
