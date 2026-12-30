import { ServiceClient } from './client.js';

/** Typed wrapper over the payments API. The console's key has the payments service's `write` role. */
export class PaymentsClient extends ServiceClient {
  /** Stripe calls are bounded by STRIPE_TIMEOUT_MS (up to 80 s) on the service. */
  static PROVIDER_MS = 90_000;
  /** A reconciliation walks every open payment against the provider; the service bounds it at 10 minutes. */
  static RECONCILE_MS = 600_000;

  /** @param {string} s */
  static seg(s) { return encodeURIComponent(s); }

  /** @param {Record<string, string|number|undefined>} q */
  payments(q) {
    const p = new URLSearchParams();
    for (const k of ['status', 'customer', 'email', 'currency', 'minAmount', 'maxAmount', 'from', 'to', 'metaKey', 'metaValue', 'limit', 'cursor']) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/payments?${p}`);
  }
  /** @param {string} id */
  payment(id) { return this.json('GET', `/v1/payments/${PaymentsClient.seg(id)}`); }
  /** @param {string} id */
  cancel(id) { return this.json('POST', `/v1/payments/${PaymentsClient.seg(id)}/cancel`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {string} id */
  anonymize(id) { return this.json('POST', `/v1/payments/${PaymentsClient.seg(id)}/anonymize`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** Reads every payment of the window from Stripe: bounded by 200 payments. @param {{ from: string, to: string, repair?: boolean }} body */
  reconcile(body) { return this.json('POST', '/v1/reconciliation', { body, timeoutMs: PaymentsClient.RECONCILE_MS }); }
  /** @param {string} id */
  sync(id) { return this.json('POST', `/v1/payments/${PaymentsClient.seg(id)}/sync`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {string} id @param {{ amount?: number, reason?: string }} body @param {string} idempotencyKey */
  refund(id, body, idempotencyKey) { return this.json('POST', `/v1/payments/${PaymentsClient.seg(id)}/refunds`, { body, headers: { 'idempotency-key': idempotencyKey }, timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** Take all or part of an authorised (`requires_capture`) payment. @param {string} id @param {{ amount?: number }} body @param {string} idempotencyKey */
  capture(id, body, idempotencyKey) { return this.json('POST', `/v1/payments/${PaymentsClient.seg(id)}/capture`, { body, headers: { 'idempotency-key': idempotencyKey }, timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {Record<string, string|number|undefined>} q */
  customers(q) {
    const p = new URLSearchParams();
    for (const k of ['email', 'limit', 'cursor']) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/customers?${p}`);
  }
  /** @param {string} id */
  customer(id) { return this.json('GET', `/v1/customers/${PaymentsClient.seg(id)}`); }
  /** Saved methods, read live from the provider. @param {string} id */
  paymentMethods(id) { return this.json('GET', `/v1/customers/${PaymentsClient.seg(id)}/payment-methods`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {string} id @param {string} pmId */
  detachPaymentMethod(id, pmId) { return this.json('DELETE', `/v1/customers/${PaymentsClient.seg(id)}/payment-methods/${PaymentsClient.seg(pmId)}`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** Mirrored provider payouts, newest first. @param {Record<string, string|number|undefined>} q */
  payouts(q) {
    const p = new URLSearchParams();
    for (const k of ['limit', 'cursor']) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/payouts?${p}`);
  }
  /** Provider balance against the ledger net, one provider call. */
  balance() { return this.json('GET', '/v1/balance', { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {{ limit?: number, cursor?: string }} q */
  events(q) {
    const p = new URLSearchParams();
    for (const k of /** @type {const} */ (['limit', 'cursor'])) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/provider-events?${p}`);
  }
  /** @param {Record<string, string|number|undefined>} q */
  disputes(q) {
    const p = new URLSearchParams();
    for (const k of ['status', 'open', 'payment', 'limit', 'cursor']) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/disputes?${p}`);
  }
  /** @param {string} id @param {{ evidence: Record<string, string>, submit?: boolean }} body */
  disputeEvidence(id, body) { return this.json('POST', `/v1/disputes/${PaymentsClient.seg(id)}/evidence`, { body, timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** @param {string} id */
  acceptDispute(id) { return this.json('POST', `/v1/disputes/${PaymentsClient.seg(id)}/accept`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  /** Ledger entries, newest first, with the balance per currency. @param {Record<string, string|number|undefined>} q */
  ledger(q) {
    const p = new URLSearchParams();
    for (const k of ['limit', 'cursor']) if (q[k] !== undefined && q[k] !== '') p.set(k, String(q[k]));
    return this.json('GET', `/v1/ledger?${p}`);
  }
  /** Ends within 25 s on the service; `remaining` above 0 asks for another call. @param {string} id */
  anonymizeCustomer(id) { return this.json('POST', `/v1/customers/${PaymentsClient.seg(id)}/anonymize`, { timeoutMs: PaymentsClient.PROVIDER_MS }); }
  stats() { return this.json('GET', '/v1/stats'); }

  /** Overview card facts, from `/v1/stats`. */
  async summary() {
    const s = /** @type {any} */ (await this.stats());
    const count = (/** @type {string} */ k) => Number(s.byStatus[k] ?? 0);
    return { provider: s.provider, succeeded: count('succeeded') + count('partially_refunded') + count('refunded'), pending: count('pending') + count('processing'), volume24h: s.volume24h, outboxDead: s.outbox.dead };
  }
}
