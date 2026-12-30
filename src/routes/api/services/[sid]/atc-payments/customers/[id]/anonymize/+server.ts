import { PaymentsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record, type JsonObject } from '#lib/server/m4.js';
export const POST = jsonRoute({ auth: 'admin', params: Schemas.paymentCustomerParams, handler: async (context) => { const output = await context.runtime.clients.get(context.params.sid, PaymentsClient).anonymizeCustomer(context.params.id) as JsonObject; record(context, 'atc-payments.customer.anonymize', context.params.id, { service: context.params.sid, payments: output.paymentsAnonymized, remaining: output.remaining }); return output; } });
