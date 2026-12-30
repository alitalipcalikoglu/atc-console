import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Layers } from '../src/lib/client/layers.js';

const setup = () => {
  const window = new EventTarget();
  const body = { style: { overflow: 'auto' } };
  const layers = new Layers(() => ({ window, body }));
  /** @type {string[]} */ const heard = [];
  const open = (/** @type {string} */ name, modal = true) => layers.open({ modal, keydown: () => heard.push(name) });
  const press = () => window.dispatchEvent(new Event('keydown'));
  return { layers, body, heard, open, press };
};

test('only the newest layer hears the keyboard', () => {
  const { heard, open, press } = setup();
  const first = open('first');
  const second = open('second');
  assert.ok(second.order > first.order);
  press();
  assert.equal(second.close(), true);
  press();
  assert.equal(first.close(), true);
  press();
  assert.deepEqual(heard, ['second', 'first']);
});

test('the page stays locked until the last modal layer is gone, in whatever order they close', () => {
  const { layers, body, open, press, heard } = setup();
  const dialog = open('dialog');
  const second = open('second');
  const menu = open('menu', false);
  assert.equal(body.style.overflow, 'hidden');
  assert.equal(dialog.close(), false, 'it was not on top');
  assert.equal(body.style.overflow, 'hidden');
  assert.equal(second.close(), false);
  assert.equal(body.style.overflow, 'auto');
  assert.equal(layers.modal, false);
  press();
  assert.equal(menu.close(), true);
  assert.equal(menu.close(), false);
  assert.deepEqual(heard, ['menu']);
});
