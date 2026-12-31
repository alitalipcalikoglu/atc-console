/**
 * The shared components that have logic of their own, each mounted alone in a real Chrome and used as
 * a person would: real clicks and key presses, and what the component reported back. The bundle is
 * built from the components' source with Vite; no console server is involved.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';
import { BrowserHarness, Wait } from './lib/browser-harness.mjs';

const harness = new BrowserHarness('console-components');
const out = join(harness.scratch, 'bundle');
// The app's global styles go in by themselves: what a component leaves to app.css is part of how it behaves.
const styles = readFileSync(resolve('src/app.css'));
await build({
  configFile: false,
  logLevel: 'error',
  plugins: [svelte({ configFile: false })],
  resolve: { conditions: ['browser'] },
  build: { outDir: out, emptyOutDir: true, lib: { entry: resolve('scripts/components/entry.js'), formats: ['es'], fileName: () => 'entry.js', cssFileName: 'entry' } },
  define: { 'process.env.NODE_ENV': '"production"' },
});

const server = createServer((request, response) => {
  const name = request.url === '/' ? '' : String(request.url).slice(1);
  if (!name) return response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/entry.css"><body><script type="module" src="/entry.js"></script>');
  if (name === 'app.css') return response.writeHead(200, { 'content-type': 'text/css' }).end(styles);
  try {
    const body = readFileSync(join(out, name));
    response.writeHead(200, { 'content-type': extname(name) === '.css' ? 'text/css' : 'text/javascript' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));

/** Keys as a keyboard sends them: [virtual code, text]. */
const KEYS = /** @type {Record<string, [number, string?]>} */ ({ Tab: [9], Escape: [27], Enter: [13, '\r'], Backspace: [8], ',': [188, ','] });

class Page {
  /** @param {string} expression */
  js(expression) { return harness.evaluate(expression); }

  /** @param {string} name @param {Record<string, unknown>} [initial] */
  show(name, initial = {}) { return this.js(`stage.show(${JSON.stringify(name)}, ${JSON.stringify(initial)})`); }

  /** @param {Record<string, unknown>} next */
  set(next) { return this.js(`stage.set(${JSON.stringify(next)})`); }

  events() { return this.js('stage.events'); }

  /** A click where the element is, so whatever lies on top of it takes it. @param {string} selector @param {{ x?: number, y?: number }} [at] */
  async click(selector, at) {
    const point = at ?? await this.js(`(() => { const el = ${selector.startsWith('=') ? selector.slice(1) : `document.querySelector(${JSON.stringify(selector)})`}; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await harness.cdp.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
  }

  /** @param {string} key @param {{ shift?: boolean }} [o] */
  async press(key, { shift = false } = {}) {
    const [code, text] = KEYS[key];
    await harness.cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, windowsVirtualKeyCode: code, text, modifiers: shift ? 8 : 0 });
    await harness.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
  }

  /** @param {string} text */
  type(text) { return harness.cdp.send('Input.insertText', { text }); }

  /** What has the focus, by id or accessible name. */
  focused() { return this.js(`document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName`); }

  /** @param {string} selector */
  count(selector) { return this.js(`document.querySelectorAll(${JSON.stringify(selector)}).length`); }
}

const page = new Page();
const button = (/** @type {string} */ text) => `=[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;

/** The dialog's own action. */
const primary = `document.querySelector('.dialog-foot .btn.primary')`;
/** Replaces a field's text the way a person does: everything selected, then typed or deleted. @param {string} selector @param {string} text */
async function fill(selector, text) {
  await page.js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select(); })()`);
  if (text) await page.type(text);
  else await page.press('Backspace');
}
const save = () => page.click('.dialog-foot .btn.primary');
/** What the form handed over last. @returns {Promise<any[]>} */
const submitted = async () => (await page.events()).filter((/** @type {any[]} */ e) => e[0] === 'submit').at(-1).slice(1);
/** The text under a number field. @param {string} selector */
const message = (selector) => page.js(`document.querySelector(${JSON.stringify(selector)}).nextElementSibling?.textContent.trim()`);
const JOB = { name: 'nightly', description: '', tags: [], enabled: true, schedule: { cron: '0 9 * * *', timezone: 'UTC' }, target: { url: 'https://e.example/r', method: 'POST', headers: {} }, targetKey: null, timeoutMs: 30000, retry: { max: 3, backoffSec: 30 }, misfire: 'fire_now', overlap: 'skip', maxConcurrency: 1, minIntervalSec: 0, jitterSec: 0, disableAfterFailures: 5 };

const CASES = {
  async 'Dialog keeps the focus inside, closes the newest on Escape and gives the focus back'() {
    await page.show('dialog', { open: false, second: false, wide: false });
    await page.click('#opener');
    assert.equal(await page.focused(), 'first-input', 'the first field has the focus');
    assert.equal(await page.js('document.body.style.overflow'), 'hidden');
    await page.press('Tab', { shift: true });
    await page.press('Tab', { shift: true });
    assert.equal(await page.focused(), 'last', 'Shift+Tab wraps from the first control to the last');
    await page.press('Tab');
    assert.equal(await page.focused(), 'Close', 'Tab wraps from the last control to the first');
    await page.click('#second-opener');
    assert.equal(await page.focused(), 'inner-input');
    await page.press('Escape');
    assert.deepEqual(await page.events(), [['close', 'second']], 'only the newest dialog answers');
    assert.equal(await page.focused(), 'second-opener');
    assert.equal(await page.js('document.body.style.overflow'), 'hidden', 'the first dialog still holds the page');
    await page.press('Escape');
    assert.equal(await page.focused(), 'opener');
    assert.equal(await page.js('document.body.style.overflow'), '');
    assert.equal(await page.count('.dialog'), 0);
  },
  async 'Dialog closes on the backdrop only, and a wide one is wider'() {
    await page.show('dialog', { open: true, second: false, wide: false });
    const narrow = await page.js(`document.querySelector('.dialog').offsetWidth`);
    await page.click('.dialog-body');
    assert.equal(await page.count('.dialog'), 1);
    await page.click('.backdrop', { x: 5, y: 5 });
    assert.equal(await page.count('.dialog'), 0);
    await page.set({ open: true, wide: true });
    assert.ok(await page.js(`document.querySelector('.dialog').offsetWidth`) > narrow);
  },
  async 'Confirm waits for the typed word, forgets it when reopened and locks while busy'() {
    await page.show('confirm', { open: true, typeWord: 'orders', danger: true, busy: false });
    const confirm = `[...document.querySelectorAll('.dialog-foot button')][1]`;
    assert.equal(await page.count('.danger-text'), 1, 'an irreversible action says so');
    assert.equal(await page.js(`${confirm}.disabled`), true);
    await page.type('order');
    assert.equal(await page.js(`${confirm}.disabled`), true);
    await page.type('s ');
    assert.equal(await page.js(`${confirm}.disabled`), false, 'surrounding spaces do not matter');
    await page.click(`=${confirm}`);
    assert.deepEqual(await page.events(), [['confirm']]);
    await page.set({ busy: true });
    assert.equal(await page.js(`[...document.querySelectorAll('.dialog-foot button')].every((b) => b.disabled)`), true);
    await page.set({ open: false, busy: false });
    await page.set({ open: true });
    assert.equal(await page.js(`document.querySelector('#confirm-word').value`), '');
    assert.equal(await page.js(`${confirm}.disabled`), true);
    await page.press('Escape');
    assert.deepEqual((await page.events()).at(-1), ['cancel']);
  },
  async 'Confirm without a word is ready at once'() {
    await page.show('confirm', { open: true, danger: false, busy: false });
    assert.equal(await page.count('.danger-text'), 0);
    await page.click(`=[...document.querySelectorAll('.dialog-foot button')][1]`);
    assert.deepEqual(await page.events(), [['confirm']]);
  },
  async 'Confirm that asks for a reason stays locked until one is written, and hands it over'() {
    await page.show('confirm', { open: true, danger: true, reasonLabel: 'Reason' });
    const locked = () => page.js(`document.querySelector('.dialog-foot .btn.solid').disabled`);
    assert.equal(await locked(), true);
    await fill('#confirm-reason', '  ');
    assert.equal(await locked(), true);
    await fill('#confirm-reason', 'compared with the log ');
    await page.click('.dialog-foot .btn.solid');
    assert.deepEqual(await page.events(), [['confirm', 'compared with the log']]);
  },
  async 'RowMenu runs a choice once, with the focus back on its button, and closes'() {
    await page.show('rowmenu');
    await page.click('[aria-label="row"]');
    assert.equal(await page.count('[role="menu"]'), 1);
    await page.click(button('row off'));
    assert.deepEqual(await page.events(), [], 'a disabled item does nothing');
    await page.click(button('row edit'));
    assert.deepEqual(await page.events(), [['run', 'row edit', 'row']]);
    assert.equal(await page.count('[role="menu"]'), 0);
    assert.equal(await page.focused(), 'row');
  },
  async 'RowMenu closes on Escape, a click elsewhere, scrolling and another menu'() {
    await page.show('rowmenu');
    await page.click('[aria-label="row"]');
    await page.press('Escape');
    assert.equal(await page.count('[role="menu"]'), 0);
    assert.equal(await page.focused(), 'row');
    await page.click('[aria-label="row"]');
    await page.click('#outside');
    assert.equal(await page.count('[role="menu"]'), 0);
    await page.click('[aria-label="row"]');
    await page.js(`window.dispatchEvent(new Event('scroll'))`);
    await Wait.until(async () => await page.count('[role="menu"]') === 0, 'closed by scrolling', 2000);
    await page.click('[aria-label="row"]');
    await page.click('[aria-label="corner"]');
    assert.equal(await page.count('[role="menu"]'), 1);
    await page.click('[aria-label="corner"]');
    assert.equal(await page.count('[role="menu"]'), 0, 'its own button closes it');
  },
  async 'RowMenu stays inside the window and lists a nested menu among its own controls'() {
    await page.show('rowmenu');
    await page.click('[aria-label="corner"]');
    assert.equal(await page.js(`(() => { const r = document.querySelector('[role="menu"]').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0; })()`), true);
    await page.click('[aria-label="bar"]');
    assert.equal(await page.count('[aria-label="nested"]'), 0, 'no second menu button');
    await page.click(button('nested edit'));
    assert.deepEqual(await page.events(), [['run', 'nested edit', 'bar']]);
    assert.equal(await page.count('[role="menu"]'), 0);
    await page.click('[aria-label="bar"]');
    await page.click('#own');
    assert.deepEqual((await page.events()).at(-1), ['own']);
    assert.equal(await page.count('[role="menu"]'), 0, 'using one of the controls closes the menu');
  },
  async 'LoadMore shows only with a next page, waits for the running one and reports a failure'() {
    await page.show('loadmore', { cursor: null, more: false, loading: false, fails: false });
    assert.equal(await page.count('button'), 0);
    await page.set({ cursor: 'next' });
    await page.click('button');
    assert.deepEqual(await page.events(), [['load']]);
    for (const busy of [{ more: true }, { more: false, loading: true }]) {
      await page.set(busy);
      assert.equal(await page.js(`document.querySelector('button').disabled`), true);
    }
    await page.set({ loading: false, fails: true });
    await page.click('button');
    await Wait.until(() => page.js(`stage.toasts.items.some((t) => t.kind === 'danger' && t.text.includes('page not loaded'))`), 'the failure toast', 2000);
  },
  async 'Switch asks for the other state and ignores clicks while busy or disabled'() {
    await page.show('switch', { checked: false, disabled: false, busy: false });
    await page.click('[role="switch"]');
    await page.set({ checked: true });
    assert.equal(await page.js(`document.querySelector('[role="switch"]').getAttribute('aria-checked')`), 'true');
    await page.click('[role="switch"]');
    for (const locked of [{ busy: true }, { busy: false, disabled: true }]) {
      await page.set(locked);
      await page.click('[role="switch"]');
    }
    assert.deepEqual(await page.events(), [['change', true], ['change', false]]);
  },
  async 'CopyButton copies, says so for a moment, and reports a clipboard that refuses'() {
    await page.show('copy', { label: 'Copy id' });
    await page.js(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { stage.events.push(['copied', text]); } } })`);
    await page.click('button');
    assert.deepEqual(await page.events(), [['copied', 's3cr3t-id']]);
    await Wait.until(() => page.js(`document.querySelector('button').textContent.trim() === 'Copied' && stage.toasts.items[0]?.kind === 'ok'`), 'the confirmation', 2000);
    await Wait.until(() => page.js(`document.querySelector('button').textContent.trim() === 'Copy id'`), 'the label again', 4000);
    await page.js(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } })`);
    await page.click('button');
    await Wait.until(() => page.js(`stage.toasts.items.some((t) => t.kind === 'warn')`), 'the warning', 2000);
    assert.equal(await page.js(`document.querySelector('button').textContent.trim()`), 'Copy id');
  },
  async 'Tags adds trimmed unique values on Enter, comma and leaving the field, and removes them'() {
    await page.show('tags', { tags: ['one'], id: 'tags', pick: false });
    const tags = () => page.js('stage.get().tags');
    await page.click('#tags');
    for (const [text, key] of [['  two ', 'Enter'], ['three', ','], ['two', 'Enter'], ['   ', 'Enter']]) {
      await page.type(text);
      await page.press(key);
    }
    assert.deepEqual(await tags(), ['one', 'two', 'three']);
    await page.type('x');
    await page.press('Backspace');
    assert.deepEqual(await tags(), ['one', 'two', 'three'], 'Backspace edits the typed text first');
    await page.press('Backspace');
    assert.deepEqual(await tags(), ['one', 'two']);
    await page.type('four');
    await page.click('#elsewhere');
    assert.deepEqual(await tags(), ['one', 'two', 'four']);
    await page.click('[aria-label="Remove"]');
    assert.deepEqual(await tags(), ['two', 'four']);
    assert.equal((await page.events()).filter((e) => e[0] === 'change').length, 5);
  },
  async 'Tags stops at twenty, and a read-only chip filters without opening its row'() {
    await page.show('tags', { tags: Array.from({ length: 20 }, (_, i) => `t${i}`), id: 'tags', pick: false });
    assert.equal(await page.count('input'), 0);
    await page.show('tags', { tags: ['blue'], pick: true });
    await page.click('button.pick');
    assert.deepEqual(await page.events(), [['pick', 'blue']]);
    await page.show('tags', { tags: ['blue'], pick: false });
    assert.equal(await page.count('input, .tags button'), 0);
  },
  async 'LimitsEditor adds rows up to its maximum, keeps one, and flags repeated windows and bad numbers'() {
    await page.show('limits', { rows: [{ n: 1, unit: 'm', limit: 100 }], max: 3, disabled: false });
    const error = () => page.js(`[...document.querySelectorAll('.error')].map((e) => e.textContent.trim())`);
    assert.equal(await page.js(`document.querySelector('.limit-row button').disabled`), true, 'the last limit stays');
    await page.click('button.add');
    assert.equal(await page.count('.limit-row'), 2);
    assert.equal((await error()).length, 2, 'both rows of a repeated window are flagged');
    await page.js(`(() => { const s = document.querySelectorAll('.limit-row select')[1]; s.value = 'h'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    assert.deepEqual(await error(), []);
    await page.js(`(() => { const i = document.querySelector('.limit-row input'); i.value = '-1'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.equal((await error()).length, 1);
    await page.click('button.add');
    assert.equal(await page.count('button.add'), 0, 'no more than the maximum');
    await page.click('.limit-row button');
    assert.equal(await page.count('.limit-row'), 2);
    assert.deepEqual(await page.js('stage.get().rows.map((r) => r.unit)'), ['h', 'm']);
    await page.set({ disabled: true });
    assert.equal(await page.js(`[...document.querySelectorAll('.limit-row :is(input, select, button), button.add')].every((c) => c.disabled)`), true);
  },
  async 'PolicyForm: a typed bucket capacity is sent, an emptied limit is refused'() {
    await page.show('PolicyForm');
    await fill('#pf-name', 'api');
    await fill('.limit-row input', '');
    assert.equal(await page.js(primary + '.disabled'), true, 'an emptied limit is not 0');
    assert.equal(await page.count('.limit-row .error'), 1);
    await page.click(`=[...document.querySelectorAll('.seg button')][1]`);
    await fill('#pf-capacity', '');
    assert.equal(await message('#pf-capacity'), 'This field is required.');
    await fill('#pf-capacity', '500');
    await save();
    assert.equal((await submitted())[0].capacity, 500);
  },
  async 'OverrideForm: capacity and rate can be typed, an emptied rate keeps the policy rate'() {
    await page.show('OverrideForm', { subject: 'key_1', policy: { algorithm: 'token_bucket', capacity: 100, refillPerSec: 10 } });
    await fill('#of-capacity', '500');
    await fill('#of-rate', '2.5');
    await save();
    assert.deepEqual([(await submitted())[1].capacity, (await submitted())[1].refillPerSec], [500, 2.5]);
    await fill('#of-rate', '');
    await save();
    assert.equal('refillPerSec' in (await submitted())[1], false);
  },
  async 'LinkForm: a typed click limit is sent and an emptied one means none'() {
    await page.show('LinkForm', { sid: 'atc-shortlink', title: 'New', submitLabel: 'Create' });
    await fill('input[type="url"]', 'https://example.com/a');
    await fill('input[type="number"]', '5');
    await save();
    assert.equal((await submitted())[0].maxClicks, 5);
    await fill('input[type="number"]', '');
    await save();
    assert.equal((await submitted())[0].maxClicks, null);
  },
  async 'SubscriptionForm: an emptied timeout restores the server default'() {
    await page.show('SubscriptionForm', { initial: { name: 'a', description: '', url: 'https://e.example/h', events: ['*'], headers: {}, retry: null, timeoutMs: 5000, filter: [], maxPerSecond: 0, status: 'active' } });
    await fill('#sf-timeout', '');
    await save();
    assert.deepEqual(await submitted(), [{ timeoutMs: null }]);
    await fill('#sf-rate', '');
    assert.equal(await page.js(primary + '.disabled'), true);
  },
  async 'JobForm: an emptied failure limit is left out on create and refused on edit, never 0'() {
    await page.show('JobForm', { sid: 'atc-scheduler', targetKeys: [], timezones: ['UTC'] });
    await fill('#jf-name', 'nightly');
    await fill('#jf-url', 'https://e.example/r');
    await save();
    assert.equal('disableAfterFailures' in (await submitted())[0], false);
    await page.show('JobForm', { sid: 'atc-scheduler', targetKeys: [], timezones: ['UTC'], initial: JOB });
    await fill('#jf-daf', '');
    assert.equal(await page.js(primary + '.disabled'), true);
    assert.equal(await message('#jf-daf'), 'This field is required.');
    await fill('#jf-daf', '0');
    await save();
    assert.deepEqual(await submitted(), [{ disableAfterFailures: 0 }]);
  },
  async 'JobForm: a refused target key is shown at its field until the URL or key changes'() {
    await page.show('JobForm', { sid: 'atc-scheduler', targetKeys: ['flags'], timezones: ['UTC'], initial: { ...JOB, targetKey: 'flags' } });
    const shown = () => page.js(`document.querySelector('#jf-key-error')?.textContent ?? ''`);
    await fill('#jf-url', 'https://other.example/r');
    await save();
    await page.set({ keyError: 'target key "flags" may only be sent to https://e.example (TARGET_KEYS)' });
    assert.match(await shown(), /may only be sent to/);
    assert.equal(await page.js(`document.querySelector('#jf-key').getAttribute('aria-invalid')`), 'true');
    await fill('#jf-url', 'https://e.example/r2');
    assert.equal(await shown(), '');
  },
  async 'QueueForm: an emptied push timeout restores the server default'() {
    await page.show('QueueForm', { initial: { name: 'emails', description: '', visibilitySec: 30, maxAttempts: 5, backoffBaseSec: 5, backoffMaxSec: 900, defaultTtlSec: 0, maxDepth: 0, push: { url: 'https://e.example/h', concurrency: 1, timeoutMs: 5000, retry: null } } });
    await fill('#qf-push-timeout', '');
    await save();
    assert.equal((await submitted())[1].push.timeoutMs, null);
    await fill('#qf-depth', '');
    assert.equal(await page.js(primary + '.disabled'), true);
  },
  async 'MonitorForm and a number flag: an emptied required number blocks saving'() {
    await page.show('MonitorForm', { initial: { id: 'a', name: 'A', kind: 'http', url: 'https://e.example', intervalSec: 60, timeoutMs: 5000, expectStatus: [200], failThreshold: 2 } });
    assert.equal(await page.js(primary + '.disabled'), false);
    await fill('#mf-int', '');
    assert.equal(await page.js(primary + '.disabled'), true);
    await page.show('FlagForm');
    await fill('#ff-key', 'a.b');
    await page.click(`=[...document.querySelectorAll('.seg button')].find((b) => b.textContent.trim() === 'number')`);
    await fill('#ff-on', '');
    assert.equal(await page.js(primary + '.disabled'), true);
    await fill('#ff-on', '1.5');
    await save();
    assert.equal((await submitted())[0].value, 1.5);
  },
};

let failed = 0;
try {
  await harness.startChrome();
  harness.origin = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  await harness.navigate('/');
  await harness.waitJs('Boolean(window.stage)', 'the component bundle');
  for (const [name, run] of Object.entries(CASES)) {
    try {
      await run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}\n${/** @type {Error} */ (error).message}`);
    }
  }
  assert.deepEqual(harness.pageExceptions, []);
  assert.equal(failed, 0, `${failed} component checks failed`);
  console.log(`component checks passed: ${Object.keys(CASES).length}`);
} finally {
  server.close();
  await harness.stop();
}
