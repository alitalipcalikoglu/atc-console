import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Dictionary } from '../src/lib/client/i18n/dictionary.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const AREAS = join(SRC, 'lib/client/i18n');
const DICT = Dictionary.join();
const LANGS = /** @type {const} */ (['en', 'tr']);

/**
 * The values each built key can take, by the text before its first `${…}`. They are the states and
 * choices the services' OpenAPI documents and the console's own forms define.
 */
const DYNAMIC = {
  'account.theme': 'System Light Dark',
  'admins.': 'admin viewer',
  'bk.s.': 'running ok failed',
  'bk.t.': 'schedule manual pre-restore',
  'ct.mtDone.': 'added updated unchanged',
  'ct.reason.': 'edit import remove restore mt',
  'ct.rv.': 'pending approved rejected',
  'ct.rvSkip.': 'SELF_REVIEW CHANGED NOT_FOUND INVALID_LOCALE',
  'ev.': 'success failure denied',
  'ex.catchUp.': 'none one all',
  'ex.catchUpHint.': 'none one all',
  'ex.delim.': 'comma semicolon tab',
  'ex.event.': 'sent failed',
  'ex.notify.': 'pending sent failed',
  'ex.status.': 'queued running succeeded failed cancelled',
  'fl.': 'value offValue percentage rules variations',
  'fl.ch.': 'pending approved rejected expired',
  'fl.kind.': 'update copy flag segment',
  'fl.reason.': 'disabled rule rollout excluded default missing prerequisite variation',
  'gateway.breaker.': 'closed half-open open',
  'ge.kind.': 'public private loopback link-local multicast reserved unspecified',
  'ge.tab.': 'countries currencies timezones',
  'ge.tzSource.': 'polygon nautical',
  'health.': 'ok warn danger unknown',
  'login.err.': 'INVALID_CREDENTIALS ACCOUNT_DISABLED INVALID_TOTP RATE_LIMITED TOTP_UNAVAILABLE UNAUTHENTICATED NETWORK',
  'media.': 'public private',
  'notify.': 'scheduled queued processing sent failed cancelled',
  'notify.field.': 'to cc bcc',
  'notify.reason.': 'hard_bounce complaint soft_bounce unsubscribe manual',
  'notify.src.': 'code db',
  'pm.cm.': 'automatic manual',
  'pm.ds.': 'warning_needs_response warning_under_review warning_closed needs_response under_review won lost',
  'pm.ev.': 'customer_name customer_email_address product_description service_date access_activity_log refund_policy_disclosure uncategorized_text',
  'pm.k.': 'charge refund refund_reversal dispute dispute_reversal',
  'pm.o.': 'applied ignored unknown',
  'pm.po.': 'pending in_transit paid failed canceled',
  'pm.r.': 'pending succeeded failed canceled',
  'pm.reason.': 'requested_by_customer duplicate fraudulent',
  'pm.s.': 'pending processing requires_capture succeeded partially_refunded refunded canceled',
  'qu.': 'ready delayed leased dead',
  'qu.c.': 'enqueued delivered acked nacked expired dead redriven dead_lettered ttl_expired',
  'qu.purgeWhat.': 'ready dead all',
  'qu.reason.': 'attempts nack expired lease',
  'rd.event.': 'pending sent failed disabled',
  'rd.pn.': 'decimal roman alpha',
  'rd.status.': 'queued running succeeded failed cancelled',
  'rl.algorithm.': 'sliding token_bucket leaky_bucket',
  'rl.algorithmHint.': 'sliding token_bucket leaky_bucket',
  'rl.backend.': 'sqlite memory',
  'rl.hours.': '24 72 168',
  'rl.unit.': 's m h d',
  'sc.misfire.': 'fire_now skip catch_up',
  'sc.overlap.': 'skip queue replace',
  'sc.status.': 'pending running retrying succeeded failed skipped cancelled',
  'sc.trigger.': 'schedule manual',
  'se.language.': 'none tr',
  'se.op.': 'eq gt gte lt lte between',
  'se.sort.': 'relevance newest oldest',
  'sl.': 'active disabled expired exhausted',
  'sl.password.': 'keep set remove',
  'sl.utm.': 'passthrough strip fixed',
  'sl.utmHint.': 'passthrough strip fixed',
  'stx.digest.': 'none daily weekly',
  'stx.i.': 'open closed',
  'stx.k.': 'http tcp tls dns heartbeat',
  'stx.mnt.': 'planned active ended',
  'stx.mntEvery.': 'day week month',
  'stx.mntState.': 'current upcoming past',
  'stx.routeSev.': 'all down_only',
  'stx.s.': 'up down degraded unknown paused maintenance',
  'stx.sev.': 'info warning critical',
  'stx.upd.': 'investigating identified monitoring resolved',
  'wh.auth.': 'none keep bearer basic oauth2',
  'wh.dstatus.': 'pending running retrying succeeded failed cancelled',
  'wh.status.': 'active paused disabled',
};

/** Keys whose last part is whatever a service answers: a status word, or an error code. */
const FROM_SERVICES = ['status.', 'err.'];

/** @param {string} dir @returns {string[]} */
function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path === AREAS ? [] : sources(path);
    return /\.(js|svelte)$/.test(name) ? [path] : [];
  });
}

const code = sources(SRC).map((path) => ({ path: path.slice(SRC.length + 1), text: readFileSync(path, 'utf8') }));

/** The first argument of every `t(…)` and `has(…)` call. @param {string} text */
function keyArguments(text) {
  const out = [];
  for (const m of text.matchAll(/(?<![\w.])(?:i18n\.)?(?:t|has)\(/g)) {
    const from = m.index + m[0].length;
    let end = from;
    for (let depth = 1, quote = ''; end < text.length; end++) {
      const c = text[end];
      if (quote) { if (c === '\\') end++; else if (c === quote) quote = ''; }
      else if (c === '\'' || c === '"' || c === '`') quote = c;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) break;
      else if (c === ',' && depth === 1) break;
    }
    out.push(text.slice(from, end));
  }
  return out;
}

const calls = code.flatMap(({ path, text }) => keyArguments(text).map((argument) => ({ path, argument })));
const builtPrefixes = new Set(calls.flatMap(({ argument }) => [...argument.matchAll(/`([^`$]*)\$\{/g)].map((m) => m[1])));
const builtKeys = Object.entries(DYNAMIC).flatMap(([prefix, values]) => values.split(' ').map((value) => prefix + value));

test('dictionaries: every area file is joined, and both languages have the same keys', () => {
  assert.equal(Dictionary.AREAS.length, readdirSync(AREAS).length - 1, 'every file but dictionary.js is an area');
  // Turkish has no singular form, so `<key>.one` may exist in English alone, next to its plain key.
  const singular = Object.keys(DICT.en).filter((k) => k.endsWith('.one') && !(k in DICT.tr));
  for (const k of singular) assert.ok(k.slice(0, -4) in DICT.en, `${k} has no plain key`);
  assert.deepEqual(Object.keys(DICT.en).filter((k) => !singular.includes(k)).sort(), Object.keys(DICT.tr).sort());
  for (const lang of LANGS) for (const [k, v] of Object.entries(DICT[lang])) assert.ok(v.trim(), `${lang} ${k} is empty`);
});

test('dictionaries: no key is written twice, in one file or in two', () => {
  const written = readdirSync(AREAS).filter((f) => f !== 'dictionary.js').flatMap((f) => [...readFileSync(join(AREAS, f), 'utf8').matchAll(/^ {4}'((?:[^'\\\n]|\\.)+)':/gm)].map((m) => m[1]));
  const count = new Map();
  for (const key of written) count.set(key, (count.get(key) ?? 0) + 1);
  assert.deepEqual([...count].filter(([key, n]) => n !== (key in DICT.tr ? 2 : 1)).map(([key]) => key), []);
  assert.equal(count.size, Object.keys(DICT.en).length, 'every entry is one line of the form the check reads');
});

test('dictionaries: every key the source names exists in both languages', () => {
  const missing = [];
  for (const { path, argument } of calls) {
    for (const [, key] of argument.matchAll(/(?<![=!]== )['"]([A-Za-z][\w-]*(?:\.[\w-]+)+)['"]/g)) if (!(key in DICT.en) || !(key in DICT.tr)) missing.push(`${path}: ${key}`);
  }
  // Keys kept in a list and translated later (`t(item.key)`) are written whole, under a namespace of the dictionary.
  const namespaces = new Set(Object.keys(DICT.en).map((k) => k.split('.')[0]));
  for (const { path, text } of code) {
    for (const [, key] of text.matchAll(/(?:\bkey|label|title|desc|hint):\s*'([A-Za-z]+(?:\.\w+)+)'/g)) if (namespaces.has(key.split('.')[0]) && !(key in DICT.en)) missing.push(`${path}: ${key}`);
  }
  assert.deepEqual(missing, []);
});

test('dictionaries: a built key has its values listed here, each translated in both languages', () => {
  assert.deepEqual([...builtPrefixes].filter((p) => !(p in DYNAMIC) && !FROM_SERVICES.includes(p)), [], 'built keys whose values are not listed');
  assert.deepEqual(Object.keys(DYNAMIC).filter((p) => !builtPrefixes.has(p)), [], 'listed prefixes the source no longer builds');
  assert.deepEqual(builtKeys.filter((k) => !(k in DICT.en) || !(k in DICT.tr)), []);
});

test('dictionaries: every key is used', () => {
  const written = new Set(code.flatMap(({ text }) => [...text.matchAll(/['"`]([A-Za-z][\w-]*(?:\.[\w-]+)+)['"`]/g)].map((m) => m[1])));
  const built = new Set(builtKeys);
  const unused = Object.keys(DICT.en).filter((k) => {
    // A singular form is used wherever its plain key is.
    const names = [k, k.replace(/\.one$/, '')];
    // `help.` keys have their own, stricter check in help-tips.test.js.
    return !k.startsWith('help.') && !names.some((key) => written.has(key) || built.has(key) || FROM_SERVICES.some((p) => key.startsWith(p)));
  });
  assert.deepEqual(unused, []);
});
