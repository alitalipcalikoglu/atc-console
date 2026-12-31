import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuditExport } from '../src/lib/client/audit-export.js';

test('audit export: the URL carries filters, format, a limit and the resume cursor, never stale paging', () => {
  const filters = new URLSearchParams('source=atc-auth&limit=5&cursor=old&order=at');
  const url = AuditExport.url('atc-audit', filters, { format: 'csv', rows: 2000, cursor: 'cur_9' });
  const q = new URL(url, 'http://x').searchParams;
  assert.equal(new URL(url, 'http://x').pathname, '/api/services/atc-audit/atc-audit/events/export');
  assert.deepEqual([q.get('source'), q.get('order'), q.get('format'), q.get('limit'), q.get('cursor')], ['atc-auth', 'at', 'csv', '2000', 'cur_9']);
  assert.equal(new URL(AuditExport.url('a', filters, { format: 'ndjson', rows: 1 }), 'http://x').searchParams.has('cursor'), false);
});

test('audit export: rows are counted per format and file names are reduced to safe characters', () => {
  const enc = (/** @type {string} */ s) => new TextEncoder().encode(s);
  assert.equal(AuditExport.countRows(enc('{"a":1}\n{"a":2}\n'), 'ndjson'), 2);
  assert.equal(AuditExport.countRows(enc('{"a":1}\n{"a":2}'), 'ndjson'), 2, 'no trailing newline');
  assert.equal(AuditExport.countRows(enc('seq,at\n1,x\n2,y\n'), 'csv'), 2, 'the header is not a row');
  assert.equal(AuditExport.countRows(enc(''), 'csv'), 0);
  assert.equal(AuditExport.fileName('attachment; filename="audit 1/../x.csv"', 'f'), 'audit_1_.._x.csv');
  assert.equal(AuditExport.fileName(null, 'audit.csv'), 'audit.csv');
});

test('audit export: the continuation cursor comes from the plain X-Next-Cursor header; errors carry the service code', async () => {
  const ok = await AuditExport.fetchPage('/x', 'ndjson', /** @type {any} */ (async () => new Response('{"s":1}\n{"s":2}\n', { headers: { 'x-next-cursor': 'cur_2', 'content-type': 'application/x-ndjson', 'content-disposition': 'attachment; filename="a.ndjson"' } })));
  assert.deepEqual([ok.nextCursor, ok.rows, ok.name], ['cur_2', 2, 'a.ndjson']);
  const end = await AuditExport.fetchPage('/x', 'ndjson', /** @type {any} */ (async () => new Response('{"s":3}\n')));
  assert.equal(end.nextCursor, '', 'no header means the end was reached');
  await assert.rejects(
    AuditExport.fetchPage('/x', 'csv', /** @type {any} */ (async () => new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'bad limit' } }), { status: 400 }))),
    (e) => /** @type {any} */ (e).code === 'VALIDATION_FAILED' && /** @type {any} */ (e).status === 400,
  );
});

test('audit export: a page cut at the service cap is not the end of the log', async () => {
  const body = '{"s":1}\n{"s":2}\n';
  const capped = await AuditExport.fetchPage('/x', 'ndjson', /** @type {any} */ (async () => new Response(body, { headers: { 'x-next-cursor': 'c', 'x-export-max-rows': '2' } })));
  assert.equal(AuditExport.more(capped, 10), true);
  const short = await AuditExport.fetchPage('/x', 'ndjson', /** @type {any} */ (async () => new Response(body, { headers: { 'x-next-cursor': 'c', 'x-export-max-rows': '100' } })));
  assert.deepEqual([AuditExport.more(short, 10), AuditExport.more(short, 2)], [false, true]);
});
