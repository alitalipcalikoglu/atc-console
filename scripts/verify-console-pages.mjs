/**
 * Every page of the console in real Chrome at desktop and phone width: with data it loads without
 * console errors and the layout probe is clean, open menus included; with nothing to list it shows
 * `Empty`; when its requests fail it shows `ErrorBox`. The routes come from the file system
 * ({@link PageRoutes}), the data from {@link FixtureServices}. Pages are worked through in parallel tabs.
 *
 * `PAGES_LANG=tr` and `PAGES_THEME=dark` set the language and theme,
 * `PAGES_ONLY=<substring>` runs a subset, `PAGES_TABS=<n>` sets the number of tabs. With
 * `M7_ARTIFACT_DIR=<dir>` every page is captured, and with `PAGES_DIALOGS=1` also every dialog and
 * segment that a button of the page opens, for comparing the look before and after a change. In that
 * run the layout of every dialog is probed, and a dialog that can be sent as it opened is sent: every
 * change is refused here, so it has to stay open, with the same fields, and say why.
 */
import assert from 'node:assert/strict';
import { probe } from './overflow-probe.js';
import { BrowserHarness, Wait } from './lib/browser-harness.mjs';
import { FixtureServices } from './lib/fixture-services.mjs';
import { PageRoutes } from './lib/page-routes.mjs';

const WIDTHS = [[1280, 800], [375, 812]];
const SHOTS = Boolean(process.env.M7_ARTIFACT_DIR);
const DIALOGS = Boolean(process.env.PAGES_DIALOGS);
/** The requests every page needs to be a page at all; they are never emptied or failed. */
const SHELL = new Set(['/api/session', '/api/services']);
/** Keys whose arrays are lists of rows: what "nothing yet" empties. */
const LISTS = new Set(['items', 'series', 'history', 'events', 'sessions', 'devices', 'passkeys', 'sources', 'releases', 'keys', 'versions', 'files', 'balance', 'top', 'templates', 'fonts', 'countries', 'currencies', 'timezones', 'holds', 'anchors', 'comments', 'namespaces', 'alerts', 'dead', 'sample', 'breakers', 'ledger', 'methods', 'jobs', 'runs', 'places', 'results', 'matches', 'targets', 'locales', 'changes', 'revisions', 'deliveries', 'attempts', 'updates', 'checks', 'refunds', 'disputes', 'paymentMethods', 'rules', 'variations', 'entries', 'queues', 'indexes', 'flags', 'segments']);

/** Runs in the page before any of its scripts: a standing clock and no motion, so that two runs look alike. */
const STILL = `(() => {
  // Every page starts as a first visit: no remembered theme or language but the one of this run, and no offer to install.
  // The tabs share one storage, so nothing is kept in it: a theme picked in one tab must not reach another.
  const chosen = ${JSON.stringify({ 'console.lang': process.env.PAGES_LANG, 'console.theme': process.env.PAGES_THEME })};
  Storage.prototype.getItem = (key) => chosen[key] ?? null;
  Storage.prototype.setItem = () => {};
  addEventListener('beforeinstallprompt', (event) => event.stopImmediatePropagation(), true);
  const at = Date.parse('2026-06-15T11:00:00.000Z');
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...args) { if (args.length) super(...args); else super(at); }
    static now() { return at; }
  };
  addEventListener('DOMContentLoaded', () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
})()`;

class Visitor {
  /** @param {import('./lib/browser-harness.mjs').Tab} tab @param {string} origin */
  constructor(tab, origin) {
    this.tab = tab;
    this.origin = origin;
    /** @type {'data'|'empty'|'fail'} */ this.mode = 'data';
    /** Nothing to list includes the services themselves. */ this.noServices = false;
    /** Requests under way, by id. @type {Map<string, string>} */ this.open = new Map();
    this.quietSince = 0;
    /** Changes refused since a dialog was sent. */ this.refused = 0;
  }

  async prepare() {
    const { cdp } = this.tab;
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: STILL });
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    cdp.on('Network.requestWillBeSent', ({ requestId, request }) => { this.open.set(requestId, `${request.method} ${request.url}`); });
    for (const done of ['Network.loadingFinished', 'Network.loadingFailed']) cdp.on(done, ({ requestId }) => { this.open.delete(requestId); this.quietSince = performance.now(); });
    cdp.on('Fetch.requestPaused', (event) => { this.#paused(event).catch(() => {}); });
    await cdp.send('Fetch.enable', { patterns: ['Request', 'Response'].map((requestStage) => ({ urlPattern: `${this.origin}/api/*`, requestStage })) });
  }

  /** @param {any} event */
  async #paused(event) {
    const { cdp } = this.tab;
    const { requestId, request, responseStatusCode, responseHeaders } = event;
    const { pathname } = new URL(request.url);
    const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => cdp.send('Fetch.fulfillRequest', {
      requestId, responseCode: status, responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(body)).toString('base64'),
    });
    const refused = { error: { code: 'UPSTREAM_ERROR', message: 'the service did not answer' } };
    if (responseStatusCode === undefined) {
      // Nothing is ever changed by this run (a search is a read sent as POST), and the failure state refuses every read behind the shell.
      if (request.method !== 'GET' && !pathname.endsWith('/search')) { this.refused++; return reply(502, refused); }
      if (this.mode === 'fail' && !SHELL.has(pathname)) return reply(502, refused);
      return cdp.send('Fetch.continueRequest', { requestId });
    }
    const json = responseHeaders?.some((/** @type {any} */ h) => h.name.toLowerCase() === 'content-type' && h.value.includes('json'));
    if (!json || responseStatusCode !== 200 || request.method !== 'GET') return cdp.send('Fetch.continueRequest', { requestId });
    const { body, base64Encoded } = await cdp.send('Fetch.getResponseBody', { requestId });
    const data = JSON.parse(Buffer.from(body, base64Encoded ? 'base64' : 'utf8').toString());
    const empty = this.mode === 'empty' && (!SHELL.has(pathname) || (this.noServices && pathname === '/api/services'));
    return reply(200, this.#rewrite(data, empty));
  }

  /**
   * Times the console itself stamps (its own rows, latencies) are replaced, so two runs look alike;
   * for the empty state every list of rows is emptied.
   * @param {any} value @param {boolean} empty @returns {any}
   */
  #rewrite(value, empty) {
    if (Array.isArray(value)) return value.map((v) => this.#rewrite(v, empty));
    if (typeof value === 'string') return /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? FixtureServices.AT : value;
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, v]) => {
      if (key === 'latencyMs') return [key, 9];
      if (empty && Array.isArray(v) && LISTS.has(key)) return [key, []];
      if (empty && key === 'nextCursor') return [key, null];
      return [key, this.#rewrite(v, empty)];
    }));
  }

  /** Waits until the page has drawn what it loaded. @param {string} path */
  async open_(path) {
    // Left empty first: a request the last page still had under way (a debounced search) ends with it.
    await this.tab.cdp.send('Page.navigate', { url: 'about:blank' });
    await Wait.until(() => this.tab.evaluate(`location.href === 'about:blank'`), 'blank page');
    this.open.clear();
    this.quietSince = performance.now();
    await this.tab.navigate(path);
    await this.settled(path);
  }

  /** @param {string} label */
  async settled(label) {
    const login = `document.querySelector('form') !== null && location.pathname === '/login'`;
    await Wait.until(async () => this.open.size === 0 && performance.now() - this.quietSince > 120
      && await this.tab.evaluate(`(document.querySelector('.shell') !== null || (${login})) && !document.querySelector('.skeleton') && !document.querySelector('[aria-busy=true]')`), `${label} settled`, 12_000)
      .catch(async (error) => {
        const stuck = await this.tab.evaluate(`document.querySelector('.skeleton, [aria-busy=true]')?.closest('.card, main')?.innerText.slice(0, 120) ?? document.body.innerText.slice(0, 120)`);
        throw new Error(`${error.message}; ${this.open.size} request(s) open ${[...this.open.values()].join(' ')}; waiting in: ${stuck}; ${this.tab.browserErrors.filter((e) => !e.startsWith('Failed to load')).slice(-1).join('').split('\n')[0].slice(0, 250)}`);
      });
  }

  /** @param {string} where */
  async layout(where) {
    const report = /** @type {any} */ (await this.tab.evaluate(`(${probe.toString()})()`));
    assert.equal(report.page, false, `${where}: page overflow`);
    assert.deepEqual(report.nested, [], `${where}: elements outside their parent`);
    assert.deepEqual(report.menus, [], `${where}: menus outside the viewport`);
    assert.deepEqual(report.scrollers.filter((/** @type {any} */ s) => !s.hint && report.width < 900), [], `${where}: a scroller without its hint`);
  }

  /** @param {string} name @param {number} width */
  async shoot(name, width) {
    if (!SHOTS) return;
    const height = /** @type {number} */ (await this.tab.evaluate('document.documentElement.scrollHeight'));
    await this.tab.viewport(width, Math.max(height, 800));
    await Wait.sleep(60);
    await this.tab.screenshot(`${name}-${width}`);
  }

  /** Every menu of the page, opened one at a time. @param {string} where */
  async menus(where) {
    const triggers = `[...document.querySelectorAll('[aria-haspopup=menu]')].filter((e) => e.getBoundingClientRect().width && !e.disabled)`;
    // Rows repeat their menu: the first of the table stands for the rest, beside those of the bar.
    const picks = /** @type {number[]} */ (await this.tab.evaluate(`(() => { const seen = new Set(); return ${triggers}.map((e, i) => { const key = e.closest('tbody') ? e.closest('tbody') : e; if (seen.has(key)) return -1; seen.add(key); return i; }).filter((i) => i >= 0); })()`));
    for (const i of picks) {
      // At the bottom edge of the screen, where a menu has the least room to open.
      await this.tab.evaluate(`(async () => { ${triggers}[${i}].scrollIntoView({ block: 'end', inline: 'end' }); await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); ${triggers}[${i}].click(); })()`);
      await Wait.until(() => this.tab.evaluate(`document.querySelector('[role=menu]') !== null`), `${where}: menu ${i} opens`, 5000);
      await Wait.sleep(40);
      await this.layout(`${where}, menu ${i} open`);
      await this.tab.evaluate(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), document.body.click()`);
      await Wait.until(() => this.tab.evaluate(`document.querySelector('[role=menu]') === null`), `${where}: menu ${i} closes`, 5000);
    }
  }

  /** What each button opens (a dialog, another segment), captured one at a time. @param {string} path @param {string} name @param {number} width */
  async dialogs(path, name, width) {
    // Buttons on the page, and those inside its menus (the phone app bar keeps its actions in one).
    const list = `[...document.querySelectorAll('main button, header button, header [role=menuitem]')].filter((e) => e.getBoundingClientRect().width && !e.disabled && !e.hasAttribute('aria-haspopup') && !e.closest('.helptip') && !e.classList.contains('helptip-btn'))`;
    const barMenu = `[...document.querySelectorAll('header [aria-haspopup=menu]')].find((e) => e.getBoundingClientRect().width)`;
    /** @param {boolean} menu */
    const keys = async (menu) => {
      if (menu && !(await this.tab.evaluate(`(() => { const m = ${barMenu}; m?.click(); return Boolean(m); })()`))) return [];
      await Wait.sleep(60);
      return /** @type {string[]} */ (await this.tab.evaluate(`${list}.map((e) => e.className + '|' + (e.innerText || e.getAttribute('aria-label') || e.title || ''))`));
    };
    const done = new Set();
    for (const menu of [false, true]) {
      await this.tab.viewport(width, 2400);
      await this.open_(path);
      const found = await keys(menu);
      for (let i = 0; i < found.length; i++) {
        if (done.has(found[i])) continue;
        done.add(found[i]);
        await this.open_(path);
        await keys(menu);
        await this.tab.evaluate(`${list}[${i}]?.click()`);
        await Wait.sleep(120);
        if (!(await this.tab.evaluate(`location.pathname + location.search === ${JSON.stringify(path)}`))) continue;
        await this.settled(path).catch(() => {});
        const opened = await this.tab.evaluate(`Boolean(document.querySelector('[role=dialog]')) || ${JSON.stringify(found[i])}.includes('seg') || document.querySelector('.seg [aria-pressed=true]') !== null`);
        if (!opened) continue;
        await this.tab.screenshot(`${name}-b${menu ? 'm' : ''}${String(i).padStart(2, '0')}-${width}`);
        if (await this.tab.evaluate(`Boolean(document.querySelector('[role=dialog] .dialog-foot'))`)) {
          await this.refusal(`${path} (${width}), dialog of "${found[i].split('|')[1].trim()}"`).catch((error) => { failures.push(/** @type {Error} */ (error).message.slice(0, 600)); });
        }
      }
    }
    await this.tab.viewport(width, 800);
  }

  /** The dialog on top: its probed layout, then what a refused save leaves on screen. @param {string} where */
  async refusal(where) {
    const top = `[...document.querySelectorAll('[role=dialog]')].at(-1)`;
    await this.layout(where);
    const fields = `JSON.stringify([...(${top}?.querySelectorAll('input, select, textarea') ?? [])].map((e) => e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value))`;
    const before = await this.tab.evaluate(fields);
    this.refused = 0;
    const sent = await this.tab.evaluate(`(() => { const b = [...${top}.querySelectorAll('.dialog-foot button')].findLast((e) => /primary|danger/.test(e.className)); if (!b || b.disabled) return false; b.click(); return true; })()`);
    if (!sent) return;
    await Wait.sleep(150);
    await this.settled(where).catch(() => {});
    if (!this.refused) return; // a check in the browser, or a dialog that only reads
    refusals++;
    assert.ok(await this.tab.evaluate(`Boolean(${top}?.querySelector('.dialog-error'))`), `${where}: a refused save is not shown in the dialog`);
    assert.equal(await this.tab.evaluate(fields), before, `${where}: a refused save changed what was in the dialog`);
    await this.layout(`${where}, refused`);
  }

  /** @param {string} route @param {'data'|'empty'|'fail'} mode */
  async visit(route, mode) {
    const spec = PageRoutes.TABLE[route] ?? {};
    const path = PageRoutes.path(route);
    const name = `${route.replaceAll(/[/[\]]+/g, '_').replace(/^_|_$/g, '') || 'home'}-${mode}`;
    this.mode = mode;
    this.noServices = Boolean(spec.emptyServices);
    for (const [width, height] of WIDTHS) {
      const where = `${route} (${mode}, ${width})`;
      await this.tab.viewport(width, height);
      const errors = this.tab.browserErrors.length;
      const thrown = this.tab.pageExceptions.length;
      await this.open_(path);
      if (route !== '/login') assert.equal(await this.tab.evaluate('location.pathname'), path.split('?')[0], `${where}: the page did not stay`);
      if (mode === 'empty' && spec.empty !== false) assert.ok(await this.tab.evaluate(`document.querySelector('main .state:not(.danger)') !== null`), `${where}: no Empty state`);
      if (mode === 'fail' && spec.fail !== false) assert.ok(await this.tab.evaluate(`document.querySelector('main .state.danger') !== null`), `${where}: no ErrorBox`);
      if (mode === 'data') assert.ok(!(await this.tab.evaluate(`document.querySelector('main .state.danger') !== null`)), `${where}: shows an error: ${await this.tab.evaluate(`document.querySelector('main .state.danger')?.innerText`)}`);
      await this.layout(where);
      if (mode === 'data') await this.menus(where);
      await this.shoot(name, width);
      if (DIALOGS && mode === 'data') await this.dialogs(path, name, width);
      // Refused requests are what the failure state is made of; anything thrown is a defect in every state.
      if (mode === 'fail') assert.deepEqual(this.tab.pageExceptions.slice(thrown), [], `${where}: uncaught exception`);
      else if (!DIALOGS) assert.deepEqual(this.tab.browserErrors.slice(errors), [], `${where}: console errors`);
    }
  }
}

const harness = new BrowserHarness('console-pages');
const services = new FixtureServices();
/** @type {string[]} */ const failures = [];
/** Saves that were refused in a dialog. */ let refusals = 0;
const started = performance.now();
try {
  const routes = PageRoutes.discover();
  assert.deepEqual(Object.keys(PageRoutes.TABLE).sort(), routes, 'every route has an entry in scripts/lib/page-routes.mjs, and no entry is left without a route');
  await services.listen();
  await harness.startConsole(services.services());
  await harness.startChrome();
  await harness.login('admin');
  const wanted = routes.filter((r) => r.includes(process.env.PAGES_ONLY ?? ''));
  const jobs = wanted.filter((r) => r !== '/login').flatMap((route) => /** @type {const} */ (['data', 'empty', 'fail']).map((mode) => ({ route, mode })));
  const count = Number(process.env.PAGES_TABS || 4);
  // The sign-in page only shows to someone who is not signed in.
  const stranger = new Visitor(await harness.newTab({ isolated: true }), harness.origin);
  await stranger.prepare();
  await Promise.all(Array.from({ length: count }, async (_, i) => {
    const visitor = new Visitor(i === 0 ? harness.tab : await harness.newTab(), harness.origin);
    await visitor.prepare();
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      try { await visitor.visit(job.route, job.mode); } catch (error) {
        failures.push(`${job.route} (${job.mode}): ${/** @type {Error} */ (error).message.slice(0, 900)}`);
        await visitor.tab.screenshot(`failed-${job.route.replaceAll(/\W+/g, '_')}-${job.mode}`).catch(() => {});
      }
    }
  }));
  for (const mode of /** @type {const} */ (wanted.includes('/login') ? ['data', 'empty', 'fail'] : [])) {
    await stranger.visit('/login', mode).catch((error) => failures.push(`/login (${mode}): ${error.message.slice(0, 900)}`));
  }
  console.log(`pages: ${wanted.length} routes, ${wanted.length * 3} visits at ${WIDTHS.length} widths, ${count} tabs, ${Math.round((performance.now() - started) / 1000)} s`);
  if (DIALOGS) console.log(`dialogs: ${refusals} refused saves`);
  if (services.misses.length) console.log(`no fixture for:\n  ${[...new Set(services.misses)].join('\n  ')}`);
  if (failures.length) {
    console.log(failures.sort().join('\n\n'));
    console.log(`\n${failures.length} page visit(s) failed`);
    process.exitCode = 1;
  } else console.log('console pages passed');
} finally {
  await harness.stop();
  await services.close();
}
