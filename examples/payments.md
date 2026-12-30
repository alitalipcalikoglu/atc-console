# Payments from the console

**Payments** page (one per configured `atc-payments` service; the console's key there has the `write` role): four stats (provider, Stripe or disabled, with the webhook state; paid payments with the 24 h volume per currency; payments awaiting payment; events waiting for atc-webhook-out, red when some could not be delivered), the payment list with a status switch (kept in the URL) and paging, the ledger balance per currency (charged, refunded, net) and the latest Stripe webhook events with their outcome (applied, ignored, unknown payment), **Load more** paging through the older ones (`GET /api/services/:id/atc-payments/provider-events?limit&cursor`).

Payments are created by your applications through the payments API, not in the console. With the provider disabled the list explains which variable to set.

## The payment page

Four stats (status with the last payment error, amount, refunded, still refundable), the details (ids with copy buttons, description, customer e-mail, Stripe status, creator, times, metadata), the refunds (amount, status with the failure reason, reason, who refunded, when; refunds made in the Stripe dashboard show `stripe`) and the ledger entries of the payment.

App bar (admin):

- **Refund** (when something is refundable): an amount in the payment's currency (empty = all that is left) and a reason; the button shows the exact amount and asks for a danger confirmation. Each opened dialog gets its own idempotency key, so submitting twice never refunds twice. A refund Stripe reports as pending shows as pending until its webhook arrives.
- ⋯: **Sync from Stripe** (applies Stripe's current state when webhooks were missed) and **Cancel payment** (pending or processing only; danger confirmation).

## Ledger

**Ledger** (the payments page's ⋯ menu, `/atc-payments/<sid>/ledger`) lists every money movement, newest first (charge, refund, refund reversal, dispute, dispute reversal; signed amounts), with the balance per currency (`GET /api/services/:id/atc-payments/ledger?limit&cursor`, up to 200 a page). The balance covers all entries, not only the loaded ones.

## Undelivered events

**Undelivered events** (the ⋯ menu, with their number) lists what could not be handed to atc-webhook-out after all attempts: type, the payment it is about, attempts, last error and the event's data. An administrator queues one (**Retry**) or all of them (**Retry all**) again, each after a confirmation (`POST /api/services/:id/atc-payments/outbox/dead/requeue` with `{"seqs":[7]}` or `{"all":true}`). The delivery key is unchanged, so an event atc-webhook-out already has is not fanned out twice.

## Anonymizing a customer

The customer page's **Anonymize** (admin, typed confirmation with the customer id, irreversible) removes e-mail, name and metadata here and at Stripe, detaches the saved payment methods and anonymizes every payment of the customer. The service stops after 25 s: when payments remain, the page says how many and **Anonymize** goes on where it stopped. The same after a provider error.

## Orphaned intents

The payments service has no list of them. The page warns when the service counts some (`alerts.orphanIntents`); **Reconcile** over their period lists them with the other differences, adopts them when **repair** is on, and names the steps that failed or a Stripe listing that was cut.

## Disputes

**Disputes** (app bar of the payments page) lists chargebacks Stripe reported by webhook: amount, status (needs response, under review, won, lost; inquiries are marked as such), reason, evidence deadline and the payment. *Open only* (default) hides closed ones; the payment page shows its own disputes and links here filtered to that payment.

For a dispute that needs a response (admin):

- **Evidence** opens a form with the common text fields (customer name and e-mail, product, service date, access log, refund policy, other evidence). **Save draft** stores them on Stripe and can be repeated; **Submit to issuer** sends them after a danger confirmation, after which nothing can be changed. Files are added in the Stripe dashboard.
- **Accept dispute** concedes it after a typed confirmation with the dispute id; Stripe closes it as lost.

## Recorded in the console log

`atc-payments.refund.create` (payment, amount, status), `atc-payments.payment.sync` (changed, status), `atc-payments.payment.cancel` (status), `atc-payments.dispute.evidence` (fields, submit, status), `atc-payments.dispute.accept` (status), `atc-payments.outbox.requeue` (all, how many asked and queued; never event content), `atc-payments.customer.anonymize` (payments anonymized and remaining).
