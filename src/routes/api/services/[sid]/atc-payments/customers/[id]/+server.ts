import { PaymentsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, type JsonObject } from '#lib/server/m4.js';
export const GET = jsonRoute({ auth: 'session', params: Schemas.paymentCustomerParams, handler: async ({ runtime, params }) => { const client = runtime.clients.get(params.sid, PaymentsClient); const [customer, methods] = await Promise.all([client.customer(params.id), client.paymentMethods(params.id)]); return { ...(customer as object), methods: (methods as JsonObject).items }; } });
