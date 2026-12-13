import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ExportOptions } from '../src/lib/client/export-options.js';

const COLS = ['id', 'email', 'name'];
const base = { format: 'csv', columns: COLS, picked: {}, compress: false, bom: false, delimiter: ',' };

test('export options: a create leaves defaults out', () => {
  assert.deepEqual(ExportOptions.body(base), { format: 'csv' });
  assert.deepEqual(ExportOptions.body({ ...base, format: 'ndjson', compress: true }), { format: 'ndjson', compress: 'gzip' });
  assert.deepEqual(ExportOptions.body({ ...base, bom: true, delimiter: ';' }), { format: 'csv', csv: { delimiter: ';', bom: true } });
  assert.deepEqual(ExportOptions.body({ ...base, delimiter: '\t' }), { format: 'csv', csv: { delimiter: '\t', bom: false } });
});

test('export options: columns keep the source order and carry renamed headers', () => {
  assert.deepEqual(ExportOptions.body({ ...base, picked: { name: '', id: ' ID ' } }).columns, [{ key: 'id', header: 'ID' }, { key: 'name' }]);
  assert.equal(ExportOptions.body({ ...base, picked: { ghost: 'x' } }).columns, undefined, 'a column the source does not have is not sent');
});

test('export options: xlsx never compresses and takes no CSV options', () => {
  assert.equal(ExportOptions.canCompress('xlsx'), false);
  assert.deepEqual(ExportOptions.body({ ...base, format: 'xlsx', compress: true, bom: true, delimiter: ';' }), { format: 'xlsx' });
});

test('export options: an update clears what is off and always names the CSV options', () => {
  assert.deepEqual(ExportOptions.body(base, true), { format: 'csv', columns: null, compress: null, csv: { delimiter: ',', bom: false } });
  assert.deepEqual(ExportOptions.body({ ...base, format: 'xlsx' }, true), { format: 'xlsx', columns: null, compress: null });
});

test('export options: the editor state of a stored job', () => {
  assert.deepEqual(ExportOptions.state({ format: 'csv', columns: [{ key: 'id', header: 'id' }, { key: 'email', header: 'Mail' }], compress: 'gzip', csv: { delimiter: ';', bom: true } }), { format: 'csv', picked: { id: '', email: 'Mail' }, compress: true, bom: true, delimiter: ';' });
  assert.deepEqual(ExportOptions.state(null), { format: 'csv', picked: {}, compress: false, bom: false, delimiter: ',' });
  assert.equal(ExportOptions.summary({ format: 'csv', compress: 'gzip', columns: [{}, {}] }), 'csv · gzip · 2 cols');
});
