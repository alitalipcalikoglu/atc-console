/**
 * The console routes behind the screens for payments, media, notify, search and backup actions: what
 * reaches the service, who may call it and what the console records.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { signIn, testConsole } from './helpers.js';

const CSRF = { 'x-console-request': '1' };
/** @type {{ method: string, url: string, body: any }[]} */
const seen = [];
/** @type {Record<string, { status?: number, body: any }>} `METHOD /path` → answer */
const routes = {};

const fake = createServer((req, res) => {
  const chunks = /** @type {Buffer[]} */ ([]);
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const text = Buffer.concat(chunks).toString();
    const url = String(req.url);
    seen.push({ method: String(req.method), url, body: text ? JSON.parse(text) : null });
    const answer = routes[`${req.method} ${url.split('?')[0]}`] ?? { status: 404, body: { error: { code: 'NOT_FOUND', message: 'nope' } } };
    res.writeHead(answer.status ?? 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer.body));
  });
});

/** @type {Awaited<ReturnType<typeof testConsole>>} */
let t;
/** @type {Awaited<ReturnType<typeof signIn>>} */
let admin;
/** @type {Awaited<ReturnType<typeof signIn>>} */
let viewer;

before(async () => {
  await new Promise((done) => fake.listen(0, '127.0.0.1', () => done(undefined)));
  const origin = `http://127.0.0.1:${/** @type {any} */ (fake.address()).port}`;
  t = await testConsole({ urls: { payments: origin, media: origin, notify: origin, search: origin, backup: origin } });
  admin = await signIn(t);
  viewer = await signIn(t, { username: 'looker', role: 'viewer' });
});
after(async () => { await t.app.close(); fake.close(); });

/** @param {string} url */
const get = (url) => t.app.inject({ url, headers: { cookie: viewer.cookie } });
/** @param {string} url @param {unknown} [payload] @param {Awaited<ReturnType<typeof signIn>>} [who] */
const post = (url, payload, who = admin) => t.app.inject({ method: 'POST', url, headers: { cookie: who.cookie, ...CSRF }, ...(payload === undefined ? {} : { payload }) });
/** The newest console log entry of an action. @param {string} action */
async function logged(action) {
  const res = await t.app.inject({ url: `/api/audit?action=${action}`, headers: { cookie: admin.cookie } });
  return res.json().items[0];
}
/** @param {string} type */
const svc = (type) => `/api/services/${type}/${type}`;

test('dead events: a viewer reads them, only an administrator queues them again, and the log holds counts, not content', async () => {
  for (const type of ['atc-payments']) {
    routes['GET /v1/outbox/dead'] = { body: { items: [{ seq: 7, type: 'x', data: { email: 'ann@example.com' } }], nextCursor: null } };
    routes['POST /v1/outbox/dead/requeue'] = { body: { requeued: 1 } };
    seen.length = 0;
    assert.equal((await get(`${svc(type)}/outbox/dead?limit=50`)).json().items[0].seq, 7, type);
    assert.equal(seen.at(-1)?.url, '/v1/outbox/dead?limit=50');
    assert.equal((await post(`${svc(type)}/outbox/dead/requeue`, { seqs: [7] }, viewer)).statusCode, 403);
    assert.equal((await post(`${svc(type)}/outbox/dead/requeue`, { seqs: [7], all: true })).statusCode, 400, 'one of the two, not both');
    assert.equal(seen.length, 1, 'a refused call reaches no service');
    assert.equal((await post(`${svc(type)}/outbox/dead/requeue`, { seqs: [7] })).json().requeued, 1);
    assert.deepEqual(seen.at(-1)?.body, { seqs: [7] });
    const entry = await logged(`${type}.outbox.requeue`);
    assert.deepEqual(entry.meta, { service: type, all: false, seqs: 1, requeued: 1 });
    assert.equal((await post(`${svc(type)}/outbox/dead/requeue`, { all: true })).statusCode, 200);
  }
});

test('payments: the ledger is readable, anonymizing a customer is an administrator action and reports what is left', async () => {
  const C = 'cst_mv8abcde0123456789abcdef';
  routes['GET /v1/ledger'] = { body: { items: [], balance: [], nextCursor: null } };
  routes[`POST /v1/customers/${C}/anonymize`] = { body: { customer: { id: C }, paymentMethodsDetached: 1, paymentsAnonymized: 2, remaining: 3 } };
  seen.length = 0;
  assert.equal((await get(`${svc('atc-payments')}/ledger?limit=200`)).statusCode, 200);
  assert.equal(seen.at(-1)?.url, '/v1/ledger?limit=200');
  assert.equal((await get(`${svc('atc-payments')}/ledger?limit=201`)).statusCode, 400);
  assert.equal((await post(`${svc('atc-payments')}/customers/${C}/anonymize`, undefined, viewer)).statusCode, 403);
  assert.equal((await post(`${svc('atc-payments')}/customers/${C}/anonymize`)).json().remaining, 3);
  assert.deepEqual((await logged('atc-payments.customer.anonymize')).meta, { service: 'atc-payments', payments: 2, remaining: 3 });
});
