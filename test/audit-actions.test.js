import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { DbHealth } from '../src/db-health.js';
import { AuditEvents } from '../src/domain/audit-events.js';

/** What atc-audit accepts (its `src/http/schemas.js`, `Schemas.action` and `Schemas.kind`); an event outside it is refused and lost. */
const ACTION = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9_-]+){1,5}$/;
const KIND = /^[a-z][a-z0-9_-]{0,31}$/;
const MAX_ACTION = 120;

const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** Reads every audit action the server code can record out of its source. */
class ActionScan {
  /** Constants used in place of a literal. */
  static CONSTANTS = new Map([['DbHealth.ACTION', DbHealth.ACTION]]);

  constructor() {
    /** @type {Map<string, string>} action → file it was found in */ this.actions = new Map();
    /** @type {string[]} */ this.unresolved = [];
    /** Calls that record an entry. */
    this.calls = 0;
  }

  run() {
    for (const entry of readdirSync(SRC, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(js|ts)$/.test(entry.name)) continue;
      const path = join(entry.parentPath, entry.name);
      this.#file(relative(SRC, path), readFileSync(path, 'utf8'));
    }
    return this;
  }

  /** @param {string} file @param {string} source */
  #file(file, source) {
    // Routes: record(context, <action>, …).
    for (const m of source.matchAll(/\brecord\(\s*context\s*,\s*((?:'[^']*'|[^,'])+),/g)) this.#expression(file, m[1].trim());
    // Domain classes: this.audit.record({ …, action: <action>, … }) or the shorthand `action`, a parameter of a private method.
    for (const m of source.matchAll(/\bthis\.audit\.record\(\{([^\n]*)/g)) {
      const explicit = /\baction:\s*((?:'[^']*'|[^,'}])+)/.exec(m[1]);
      if (explicit) this.#expression(file, explicit[1].trim());
      else if (/\baction,/.test(m[1])) this.#parameter(file, source, m.index);
      else this.#unknown(file, m[0]);
    }
  }

  /** Every literal of an expression (`a ? 'x' : 'y'` has two), or a known constant. @param {string} file @param {string} expression */
  #expression(file, expression) {
    this.calls++;
    const constant = ActionScan.CONSTANTS.get(expression);
    // A condition may compare with a literal of its own; only the branches are actions.
    const value = expression.includes('?') ? expression.slice(expression.indexOf('?', expression.indexOf('?.') + 2)) : expression;
    const found = constant ? [constant] : [...value.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    if (found.length === 0 || /[`+]/.test(value)) { this.unresolved.push(`${file}: ${expression}`); return; }
    for (const action of found) this.actions.set(action, file);
  }

  /** The literals passed to the private method whose `action` parameter is recorded. @param {string} file @param {string} source @param {number} at */
  #parameter(file, source, at) {
    const method = [...source.slice(0, at).matchAll(/^ {2}(?:async )?(#\w+)\([^\n]*\baction\b[^\n]*\{$/gm)].at(-1)?.[1];
    const calls = method ? [...source.matchAll(new RegExp(`this\\.${method}\\(([^\\n]*)`, 'g'))] : [];
    if (calls.length === 0) { this.#unknown(file, source.slice(at, at + 80)); return; }
    for (const call of calls) {
      const literal = /'([a-z][^'\s]*\.[^'\s]*)'/i.exec(call[1])?.[1];
      if (literal) this.#expression(file, `'${literal}'`);
      else if (/\baction\b/.test(call[1])) this.#parameter(file, source, call.index); // handed on by another method
      else this.#unknown(file, call[0]);
    }
  }

  /** @param {string} file @param {string} text */
  #unknown(file, text) { this.calls++; this.unresolved.push(`${file}: ${text}`); }
}

test('every action the console can record passes the audit service\'s pattern, prefix and target type included', () => {
  const scan = new ActionScan().run();
  assert.deepEqual(scan.unresolved, [], 'write the action as a literal, or add its constant to ActionScan.CONSTANTS');
  assert.ok(scan.actions.size > 130, `the scan still finds the calls (${scan.actions.size} actions)`);
  for (const known of ['login.failed', 'password.change_failed', 'atc-media.file.purge', 'atc-shortlink.link.dedupe', DbHealth.ACTION]) assert.ok(scan.actions.has(known), known);
  const refused = [];
  for (const [action, file] of scan.actions) {
    const event = AuditEvents.fromLogEntry({ adminId: 'a1', adminUsername: 'root', action, target: 't1', meta: null, ip: null }, 0);
    if (!ACTION.test(event.action) || event.action.length > MAX_ACTION || !KIND.test(String(event.target?.type))) refused.push(`${file}: ${action}`);
  }
  assert.deepEqual(refused, []);
});
