import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LimitRows } from '../src/lib/client/limits.js';
import { LinkSettings } from '../src/lib/client/link-settings.js';
import { NumberField } from '../src/lib/client/number-field.js';
import { QueueSend } from '../src/lib/client/queue-send.js';
import { Variations } from '../src/lib/client/variations.js';

test('NumberField: an empty field is unset where optional and invalid where required, never 0', () => {
  for (const empty of [null, undefined, '', '  ']) {
    assert.equal(NumberField.value(empty), null);
    assert.deepEqual(NumberField.problem(empty, { min: 0 }), { key: 'form.required' });
    assert.equal(NumberField.problem(empty, { min: 0, optional: true }), null);
  }
  assert.equal(NumberField.value(0), 0);
  assert.deepEqual(NumberField.problem(NaN, { optional: true }), { key: 'form.type' });
  assert.deepEqual(NumberField.problem(0, { above: 0 }), { key: 'form.above', n: '0' });
  assert.deepEqual(NumberField.problem(3, { min: 5 }), { key: 'form.min', n: '5' });
  assert.deepEqual(NumberField.problem(9, { max: 5 }), { key: 'form.max', n: '5' });
  assert.deepEqual(NumberField.problem(1.5), { key: 'form.integer' });
  assert.equal(NumberField.problem(1.5, { integer: false }), null);
});

test('limit rows: an emptied limit or window is invalid, not a limit of 0', () => {
  assert.equal(LimitRows.valid([{ n: 1, unit: 'm', limit: null }]), false);
  assert.equal(LimitRows.valid([{ n: null, unit: 'm', limit: 5 }]), false);
  assert.equal(LimitRows.valid([{ n: 1, unit: 'm', limit: 0 }]), true);
});

test('short link click limit: the number the input holds is sent, an emptied field means no limit', () => {
  const v = LinkSettings.from();
  const body = () => /** @type {{ body: Record<string, unknown> }} */ (LinkSettings.toBody(v)).body;
  v.maxClicks = 25;
  assert.equal(body().maxClicks, 25);
  v.maxClicks = null;
  assert.equal(body().maxClicks, null);
  assert.equal(LinkSettings.problems(v).any, false);
  for (const bad of [0, 1.5, NaN]) {
    v.maxClicks = bad;
    assert.equal(LinkSettings.problems(v).any, true, String(bad));
  }
  assert.equal(LinkSettings.from({ maxClicks: 7 }).maxClicks, 7);
});

test('queue send: an emptied TTL leaves the queue default, a typed 0 means never', () => {
  const draft = { body: 1, delay: null, priority: null, key: '', ttl: null };
  assert.deepEqual(QueueSend.request(draft), { body: 1 });
  assert.deepEqual(QueueSend.request({ ...draft, ttl: 0 }), { body: 1, ttlSec: 0 });
  assert.equal(QueueSend.valid(draft), true);
  assert.equal(QueueSend.valid({ ...draft, ttl: -1 }), false);
});

test('number flags: an emptied value is not saveable', () => {
  assert.equal(Variations.numbersOk('number', [0, 2.5]), true);
  assert.equal(Variations.numbersOk('number', [0, null]), false);
  assert.equal(Variations.numbersOk('number', [NaN]), false);
  assert.equal(Variations.numbersOk('string', ['']), true);
});
