import { BackupClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.backupSourceParams, query: Schemas.backupWalQuery, handler: ({ runtime, params, query }) => runtime.clients.get(params.sid, BackupClient).wal(params.id, query as Record<string, string | undefined>) });
