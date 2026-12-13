import { AuthClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const DELETE = jsonRoute({ auth: 'admin', params: Schemas.serviceIdParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, AuthClient).forgetAllDevices(context.params.id); record(context, 'atc-auth.user.devices.forget_all', context.params.id, { service: context.params.sid }); return output; } });
