import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const pages = new URL('../src/lib/pages', import.meta.url).pathname;
const files = readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.svelte')).map((f) => join(pages, f));

/** Dialogs that send nothing: they only show something. */
const VIEW_ONLY = ['open={secret !== null}', 'open={path !== null}', "t('bk.rekeyResult')", "t('ct.diff')", "t('ct.export')", "t('sl.exportTitle')", "t('rd.pageNumbers')", "t('outbox.detail')", "t('links.search')"];

test('every dialog that saves or confirms is told where to show a refusal', () => {
  const unwired = [];
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!/<(Dialog|Confirm) /.test(line) || VIEW_ONLY.some((v) => line.includes(v))) continue;
      if (!line.includes('{failure}')) unwired.push(`${relative(pages, file)}: ${line.trim().slice(0, 80)}`);
    }
  }
  assert.deepEqual(unwired, []);
});

test('a page with a dialog reports failures to it, not past it', () => {
  const past = files.filter((f) => /<(Dialog|Confirm) \{failure\}/.test(readFileSync(f, 'utf8')) && /toasts\.error\((e|err|error)\)/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(past.map((f) => relative(pages, f)), []);
});

test('a dialog is closed after the request it confirms, not before it', () => {
  const early = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const [, name, call] of text.matchAll(/\n\s*(\w+) = (?:null|false);\n\s*(?:if \(\w+\) )?(?:if \(await |await )([^\n]*)/g)) {
      // Reading the page again after a success is not part of the request.
      if (new RegExp(`open=\\{${name}\\b`).test(text) && !/\w*(load|reloadAll)\(/.test(call)) early.push(`${relative(pages, file)}: ${name}, then ${call}`);
    }
  }
  assert.deepEqual(early, []);
});

test('a failed sign-out is shown and leaves the person signed in', () => {
  const session = readFileSync(new URL('../src/lib/client/session.svelte.js', import.meta.url), 'utf8');
  const logout = /async logout\(\)[\s\S]*?\n {2}\}\n/.exec(session)?.[0] ?? '';
  assert.doesNotMatch(logout, /finally/);
  assert.match(logout, /catch \(error\) \{ if \(this\.admin\) throw error; \}/);
  assert.match(readFileSync(new URL('../src/lib/components/Shell.svelte', import.meta.url), 'utf8'), /<Confirm \{failure\} open=\{session\.logoutPending\}/);
});

const page = (/** @type {string} */ name) => readFileSync(join(pages, name), 'utf8');

test('adding or saving a content key reads the stored key first', () => {
  const save = /async function saveKey[\s\S]*?\n {2}\}\n/.exec(page('content/NamespaceDetail.svelte'))?.[0] ?? '';
  assert.match(save, /await storedKey\(key\)[\s\S]*api\.put\(/);
  assert.match(save, /!keyEntry && stored\) throw/);
});

test('geo lookups ask on submit, not on every keystroke, and share the holder that drops late answers', () => {
  const source = page('geo/Lookup.svelte');
  assert.doesNotMatch(source, /\$effect\(\(\) => \{ if \(ip\)/);
  assert.equal(source.match(/new Resource\(\(\) => api\.get\(`\$\{base\}\/(ip|phone|distance)\?/g)?.length, 3);
});

const source = (/** @type {string} */ path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('the console asks for a password, not for a length the server does not ask for', () => {
  for (const name of ['Account.svelte', 'Admins.svelte']) assert.doesNotMatch(page(name), /(next|fPassword)\.length < \d+/);
});

test('an account state is worded in the interface language', () => {
  for (const name of ['Admins.svelte', 'auth/Users.svelte', 'auth/UserDetail.svelte']) assert.doesNotMatch(page(name), /label=\{[au]\.lockedUntil[^}]*: [au]\.status\}/);
  for (const path of ['routes/+error.svelte', 'lib/components/SwaggerReference.svelte']) assert.doesNotMatch(source(path), />(Return to overview|Documentation renderer)|'Page not found'/);
});
