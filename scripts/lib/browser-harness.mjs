/**
 * What the real-Chrome verification scripts share: free ports, waiting, a minimal DevTools protocol
 * client, the console server started on a scratch database, and headless Chrome on a throwaway profile.
 * Everything a harness starts is stopped by {@link BrowserHarness#stop}.
 */
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createTcpServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Config } from '../../src/config.js';
import { ConsoleRuntime } from '../../src/lib/server/runtime.js';

const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export class Wait {
  /** @param {number} ms */
  static sleep(ms) { return new Promise((done) => setTimeout(done, ms)); }

  /** @param {() => unknown} fn @param {string} label @param {number} [timeout] */
  static async until(fn, label, timeout = 20_000) {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
      try {
        const value = await fn();
        if (value) return value;
      } catch (error) { last = error; }
      await Wait.sleep(75);
    }
    throw new Error(`${label} timed out${last ? `: ${/** @type {Error} */ (last).message}` : ''}`);
  }

  /** @returns {Promise<number>} */
  static freePort() {
    return new Promise((done, reject) => {
      const server = createTcpServer();
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        if (!address || typeof address === 'string') return reject(new Error('could not allocate port'));
        server.close((error) => (error ? reject(error) : done(address.port)));
      });
    });
  }

  /** @param {import('node:child_process').ChildProcess} child */
  static exit(child) {
    return child.exitCode !== null
      ? Promise.resolve(child.exitCode)
      : Promise.race([once(child, 'exit').then(([code]) => code), new Promise((_, reject) => setTimeout(() => reject(new Error('child exit timed out')), 10_000).unref())]);
  }
}

export class Cdp {
  /** @param {string} url */
  constructor(url) {
    this.socket = new WebSocket(url);
    this.sequence = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async open() {
    await new Promise((done, reject) => {
      this.socket.addEventListener('open', done, { once: true });
      this.socket.addEventListener('error', reject, { once: true });
    });
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
        else pending.resolve(message.result);
      } else {
        for (const listener of this.listeners.get(message.method) ?? []) listener(message.params);
      }
    });
  }

  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  send(method, params = {}) {
    const id = ++this.sequence;
    return new Promise((done, reject) => {
      // A browser that never answers (a screenshot of a page that stopped painting) fails the step instead of hanging the run.
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method}: no answer from the browser`)); }, 40_000);
      this.pending.set(id, { resolve: (/** @type {any} */ result) => { clearTimeout(timer); done(result); }, reject: (/** @type {Error} */ error) => { clearTimeout(timer); reject(error); }, method });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  /** @param {string} method @param {(params: any) => void} listener */
  on(method, listener) {
    const listeners = this.listeners.get(method) ?? [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  close() { this.socket.close(); }
}

/** One browser tab: its own DevTools connection, viewport and record of errors. */
export class Tab {
  /** @param {BrowserHarness} harness @param {Cdp} cdp */
  constructor(harness, cdp) {
    this.harness = harness;
    this.cdp = cdp;
    /** Uncaught exceptions in the page. @type {string[]} */ this.pageExceptions = [];
    /** Those plus console errors. @type {string[]} */ this.browserErrors = [];
  }

  async watch() {
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map((method) => this.cdp.send(method)));
    this.cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      const message = exceptionDetails.exception?.description ?? exceptionDetails.text;
      this.browserErrors.push(message);
      this.pageExceptions.push(message);
    });
    this.cdp.on('Runtime.consoleAPICalled', ({ type, args }) => {
      if (type === 'error') this.browserErrors.push(args.map((/** @type {any} */ a) => a.description ?? String(a.value)).join(' '));
    });
    this.cdp.on('Log.entryAdded', ({ entry }) => { if (entry.level === 'error') this.browserErrors.push(`${entry.text}${entry.url ? ` (${entry.url})` : ''}`); });
  }

  /** @param {string} expression */
  async evaluate(expression) {
    const result = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }

  /** @param {string} path */
  async navigate(path) {
    const { origin } = this.harness;
    await this.cdp.send('Page.navigate', { url: `${origin}${path}` });
    await Wait.until(() => this.evaluate(`document.readyState === 'complete' && location.origin === ${JSON.stringify(origin)}`), `navigate ${path}`);
  }

  /** @param {string} expression @param {string} label @param {number} [timeout] */
  waitJs(expression, label, timeout) { return Wait.until(() => this.evaluate(expression), label, timeout); }

  /** @param {string} name @param {boolean} [whole]  the whole document, not only what fits the viewport */
  async screenshot(name, whole = false) {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: whole });
    writeFileSync(join(this.harness.artifacts, `${name}.png`), Buffer.from(data, 'base64'));
  }

  /** @param {number} width @param {number} height */
  viewport(width, height) { return this.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); }
}

export class BrowserHarness {
  static PASSWORD = 'CorrectHorseBattery1!';
  static SECRETS_KEY = '47'.repeat(32);
  static SERVICE_KEY = 'm7-service-key-'.padEnd(40, 'x');

  /** @param {string} name  prefix of the scratch directory */
  constructor(name) {
    this.scratch = mkdtempSync(join(tmpdir(), `${name}-`));
    this.artifacts = process.env.M7_ARTIFACT_DIR || join(this.scratch, 'evidence');
    mkdirSync(this.artifacts, { recursive: true });
    /** @type {import('node:child_process').ChildProcess|undefined} */ this.runtime = undefined;
    /** @type {import('node:child_process').ChildProcess|undefined} */ this.chrome = undefined;
    /** @type {Cdp} */ this.cdp = /** @type {any} */ (undefined);
    /** @type {Tab} the first tab */ this.tab = /** @type {any} */ (undefined);
    /** @type {Tab[]} */ this.tabs = [];
    this.debuggerPort = 0;
    /** Browser-level connections kept open. @type {Cdp[]} */ this.connections = [];
    this.origin = '';
    /** Uncaught exceptions in any page. @type {string[]} */ this.pageExceptions = [];
    /** Those plus console errors. @type {string[]} */ this.browserErrors = [];
  }

  /**
   * Seeds an admin and a viewer and starts the built console on the given service list.
   * @param {Record<string, unknown>[]} services  entries of services.json
   */
  async startConsole(services) {
    const dbPath = join(this.scratch, 'console.db');
    const servicesFile = join(this.scratch, 'services.json');
    writeFileSync(servicesFile, JSON.stringify({ services }));
    const env = { DB_PATH: dbPath, SERVICES_FILE: servicesFile, M7_SERVICE_KEY: BrowserHarness.SERVICE_KEY, LOG_LEVEL: 'silent', COOKIE_SECURE: 'false', SCRYPT_LOG_N: '14', SECRETS_KEY: BrowserHarness.SECRETS_KEY };
    const seed = new ConsoleRuntime(Config.fromEnv(env));
    for (const role of ['admin', 'viewer']) await seed.adminService.create({ username: role, name: `M7 ${role}`, password: BrowserHarness.PASSWORD, role: /** @type {any} */ (role) }, null, { ip: null, userAgent: null });
    await seed.finishShutdown();
    const port = await Wait.freePort();
    this.origin = `http://127.0.0.1:${port}`;
    const runtime = fork(resolve('server.mjs'), [], {
      cwd: resolve('.'),
      env: { ...process.env, ...env, PORT: String(port), HOST: '127.0.0.1', ORIGIN: this.origin, SERVICE_TIMEOUT_MS: '5000' },
      execArgv: ['--disable-warning=ExperimentalWarning'],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    this.runtime = runtime;
    let output = '';
    runtime.stdout?.on('data', (chunk) => { output += chunk; });
    runtime.stderr?.on('data', (chunk) => { output += chunk; });
    const ready = await Promise.race([once(runtime, 'message').then(([message]) => message), Wait.exit(runtime).then(() => { throw new Error(output); })]);
    if (ready !== 'ready') throw new Error(`console did not become ready: ${output}`);
  }

  async startChrome() {
    const debuggerPort = await Wait.freePort();
    const chrome = spawn(CHROME, [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-breakpad', '--disable-crash-reporter', '--disable-default-apps', '--disable-sync', '--metrics-recording-only',
      '--safebrowsing-disable-auto-update', '--remote-allow-origins=*', `--remote-debugging-port=${debuggerPort}`,
      // Several tabs work at once; none of them may be slowed down for being in the background.
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      `--user-data-dir=${join(this.scratch, 'chrome')}`, '--window-size=1440,900', '--lang=en-US',
      '--host-resolver-rules=MAP * 0.0.0.0, EXCLUDE 127.0.0.1', 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    this.chrome = chrome;
    // Chrome's stderr is drained so a full pipe never blocks it; its content is not needed.
    chrome.stderr?.resume();
    await Wait.until(async () => (await fetch(`http://127.0.0.1:${debuggerPort}/json/version`)).ok, 'Chrome debugger');
    this.debuggerPort = debuggerPort;
    this.tab = await this.newTab();
    this.cdp = this.tab.cdp;
    this.pageExceptions = this.tab.pageExceptions;
    this.browserErrors = this.tab.browserErrors;
  }

  /** A tab of its own window, so it paints while others work. Closed with the browser. */
  async newTab({ isolated = false } = {}) {
    const version = /** @type {any} */ (await fetch(`http://127.0.0.1:${this.debuggerPort}/json/version`).then((r) => r.json()));
    const browser = new Cdp(version.webSocketDebuggerUrl);
    await browser.open();
    // An isolated tab has its own cookies; its context lives as long as this connection does.
    const context = isolated ? (await browser.send('Target.createBrowserContext')).browserContextId : undefined;
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', newWindow: true, browserContextId: context });
    if (isolated) this.connections.push(browser); else browser.close();
    const cdp = new Cdp(`ws://127.0.0.1:${this.debuggerPort}/devtools/page/${targetId}`);
    await cdp.open();
    const tab = new Tab(this, cdp);
    await tab.watch();
    this.tabs.push(tab);
    return tab;
  }

  /** @param {string} expression */
  evaluate(expression) { return this.tab.evaluate(expression); }

  /** @param {string} path */
  navigate(path) { return this.tab.navigate(path); }

  /** @param {string} expression @param {string} label @param {number} [timeout] */
  waitJs(expression, label, timeout) { return this.tab.waitJs(expression, label, timeout); }

  /** @param {string} name */
  screenshot(name) { return this.tab.screenshot(name); }

  /** @param {number} width @param {number} height */
  viewport(width, height) { return this.tab.viewport(width, height); }

  /** @param {string} username */
  async login(username) {
    const response = await fetch(`${this.origin}/api/session/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: BrowserHarness.PASSWORD }) });
    if (response.status !== 200) throw new Error(`login ${username}: ${response.status}`);
    const [name, value] = String(response.headers.get('set-cookie')).split(';', 1)[0].split('=');
    await this.cdp.send('Network.setCookie', { name, value, url: this.origin, httpOnly: true, sameSite: 'Strict' });
  }

  async stop() {
    for (const cdp of [...this.tabs.map((tab) => tab.cdp), ...this.connections]) cdp.close();
    for (const child of [this.chrome, this.runtime]) {
      if (!child || child.exitCode !== null) continue;
      child.kill('SIGTERM');
      await Wait.exit(child).catch(async () => {
        if (child.exitCode === null) child.kill('SIGKILL');
        await Wait.exit(child).catch(() => {});
      });
    }
    // Chrome's crash handler outlives the browser and keeps its stderr open, which would keep this process waiting for it.
    for (const stream of [this.chrome?.stderr, this.runtime?.stdout, this.runtime?.stderr]) stream?.destroy();
    if (!process.env.M7_ARTIFACT_DIR) rmSync(this.scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
