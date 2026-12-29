import { PaymentsClient, Schemas } from '#lib/server/m4-contract.js';
import { jsonRoute, record } from '#lib/server/m4.js';
export const DELETE = jsonRoute({ auth: 'admin', params: Schemas.paymentMethodParams, status: 204, handler: async (context) => { await context.runtime.clients.get(context.params.sid, PaymentsClient).detachPaymentMethod(context.params.id, context.params.sub); record(context, 'atc-payments.payment_method.detach', context.params.id, { service: context.params.sid, paymentMethod: context.params.sub }); } });
