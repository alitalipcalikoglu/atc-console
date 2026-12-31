import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Dictionary } from '../src/lib/client/i18n/dictionary.js';

/**
 * Static contracts of the console UI that a reviewer would otherwise re-check by hand on every
 * change: rows open through a real link, every form validates inline, every status word the badge
 * colours is translated, and no control carries a hard-coded label.
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIB = join(ROOT, 'src/lib');

/** @param {string} dir @returns {string[]} */
function svelteFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? svelteFiles(join(dir, e.name)) : e.name.endsWith('.svelte') ? [join(dir, e.name)] : []));
}

/** The markup of a component without its script, style and comments. @param {string} file */
function markup(file) {
  return readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
}

const files = svelteFiles(LIB);
const rel = (/** @type {string} */ f) => f.slice(ROOT.length);

test('ui contracts: no click-only table rows; every row that opens something is a LinkRow', () => {
  const offenders = files.filter((f) => f.endsWith('LinkRow.svelte') === false && /<tr[^>]*\bonclick=/.test(markup(f))).map(rel);
  assert.deepEqual(offenders, []);
  const linkRow = readFileSync(join(LIB, 'components/LinkRow.svelte'), 'utf8');
  assert.match(linkRow, /<a class="row-link" \{href\}>/, 'the primary cell is a real link when an href is given');
  assert.match(linkRow, /<button type="button" class="row-link"/, 'and a button when the row opens a dialog');
  assert.ok(files.filter((f) => markup(f).includes('<LinkRow ')).length >= 20, 'the list pages use LinkRow');
});

test('ui contracts: every form carries the shared inline validation and no native bubbles', () => {
  const missing = [];
  for (const f of files) {
    for (const tag of markup(f).match(/<form\b[^>]*>/g) ?? []) if (!tag.includes('{@attach FormValidation.attach}')) missing.push(`${rel(f)}: ${tag.slice(0, 80)}`);
  }
  assert.deepEqual(missing, []);
  const validation = readFileSync(join(LIB, 'client/validation.js'), 'utf8');
  assert.match(validation, /form\.noValidate = true/);
  assert.match(validation, /t\('form\.required'\)/);
});

test('ui contracts: every status word StatusBadge colours has a translation in both languages', async () => {
  const badge = readFileSync(join(LIB, 'components/StatusBadge.svelte'), 'utf8');
  const tone = /const TONE = \{([\s\S]*?)\};/.exec(badge);
  assert.ok(tone);
  const words = [...tone[1].matchAll(/(?:'([^']+)'|([a-z_]+)):\s*'/g)].map((m) => m[1] ?? m[2]);
  assert.ok(words.length > 60);
  const dict = Dictionary.join();
  const missing = words.filter((w) => !(`status.${w}` in dict.tr) || !(`status.${w}` in dict.en));
  assert.deepEqual(missing, []);
  assert.match(badge, /\?\? 'plain'/, 'an unknown word gets the plain tone');
});

test('ui contracts: labels come from the dictionary, not from literals in the markup', () => {
  const offenders = [];
  for (const f of files) {
    for (const m of markup(f).matchAll(/\b(aria-label|placeholder|title)="([A-Za-z][^"]*)"/g)) {
      // A placeholder that shows an example value (a URL, a code, a list, a word or two) documents the format; a sentence is a label.
      if (m[1] === 'placeholder' && (m[2].trim().split(/\s+/).length < 3 || /[,:/.\d@_-]/.test(m[2]))) continue;
      offenders.push(`${rel(f)}: ${m[0].slice(0, 60)}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('ui contracts: every pattern attribute compiles as a unicode-sets regular expression', () => {
  // Browsers compile `pattern` with the v flag: an unescaped `-` or other class punctuator makes checkValidity() throw and the form never validates.
  const offenders = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bpattern=(?:"([^"{}]+)"|\{'((?:[^'\\]|\\.)*)'\})/g)) {
      const pattern = m[1] ?? m[2].replace(/\\\\/g, '\\');
      try { new RegExp(`^(?:${pattern})$`, 'v'); } catch { offenders.push(`${rel(f)}: ${pattern}`); }
    }
  }
  assert.deepEqual(offenders, []);
});

test('ui contracts: a page is made anew for every path and keeps naming the instance it was opened for', () => {
  const layout = readFileSync(join(ROOT, 'src/routes/(app)/+layout.svelte'), 'utf8');
  assert.match(layout, /\{#key page\.url\.pathname\}\{@render children\(\)\}\{\/key\}/, 'one remount point for every page');
  // `sid={page.params.sid}` would be read again by a late continuation of the old page, and then name the new instance.
  const live = svelteFiles(join(ROOT, 'src/routes')).filter((f) => /=\{page\.params\./.test(readFileSync(f, 'utf8'))).map(rel);
  assert.deepEqual(live, []);
  // A change answered after the user moved on must not pull them back: pages go on through Navigation.follow.
  const jumps = svelteFiles(join(LIB, 'pages')).filter((f) => !f.endsWith('Login.svelte') && /\bgoto\(/.test(readFileSync(f, 'utf8'))).map(rel);
  assert.deepEqual(jumps, []);
});

test('ui contracts: every paged list goes through Paged, so a next page never mixes with another filter', () => {
  const pages = svelteFiles(join(LIB, 'pages')).map((f) => [rel(f), readFileSync(f, 'utf8')]);
  const loose = pages.filter(([, s]) => [...s.matchAll(/<LoadMore\b[^>]*>/g)].some(([tag]) => !/^<LoadMore (\{list\}|list=\{\w+\}) \/>$/.test(tag))).map(([f]) => f);
  assert.deepEqual(loose, []);
  // A hand-written append is the defect Paged replaces: the answer is not checked against the list on screen.
  const appended = pages.filter(([, s]) => /\[\.\.\.\w+, \.\.\.\w+\.items\]/.test(s)).map(([f]) => f);
  assert.deepEqual(appended, []);
});

test('ui contracts: a repetition count in a pattern attribute is written as a string, not read as a Svelte expression', () => {
  // `pattern="[0-9]{6}"` renders as `[0-9]6`: every correct value is then refused before it is sent.
  const eaten = svelteFiles(join(ROOT, 'src')).filter((f) => /\bpattern="[^"]*\{\d/.test(readFileSync(f, 'utf8'))).map(rel);
  assert.deepEqual(eaten, []);
});

test('ui contracts: a page refreshes through the shared button, which names itself in the phone menu', () => {
  // A hand-written icon button shows nothing but the icon among the stacked controls of the app bar menu.
  const own = svelteFiles(join(ROOT, 'src')).filter((f) => /<button class="btn[^"]*icon[^"]*"[^\n]*<Icon name="refresh"[^>]*\/><\/button>/.test(readFileSync(f, 'utf8')))
    .map(rel).filter((f) => !f.endsWith('Overview.svelte'));
  assert.deepEqual(own, []);
});

/** What is left of a `style` attribute without its `{…}` expressions, however deeply they nest. @param {string} value */
function literalPart(value) {
  let text = value;
  for (let previous = ''; previous !== text;) {
    previous = text;
    text = text.replace(/\{[^{}]*\}/g, '\u0000');
  }
  return text;
}

test('ui contracts: the only inline styles are values computed at run time', () => {
  const offenders = [];
  for (const f of [...files, ...svelteFiles(join(ROOT, 'src/routes'))]) {
    const source = markup(f);
    // Computed means every declaration takes its value from an expression (`width:{fill}%`), never a fixed one.
    for (const [attribute, value] of source.matchAll(/\sstyle(?::[\w-]+)?="([^"]*)"/g)) {
      const declarations = literalPart(value).split(';').filter(Boolean);
      // eslint-disable-next-line no-control-regex
      if (!value.includes('{') || !declarations.every((d) => /^(?:[\w-]+:)?\u0000(?:px|%)?$/.test(d))) offenders.push(`${rel(f)}:${attribute}`);
    }
    for (const [attribute] of source.matchAll(/\s(?:style(?::[\w-]+)?=\{|primaryStyle=).*/g)) offenders.push(`${rel(f)}:${attribute.slice(0, 80)}`);
  }
  assert.deepEqual(offenders, []);
});

test('ui contracts: every number field is the shared NumberInput', () => {
  // A bare `bind:value` on a number input gives a number or null, which forms then read as text or 0.
  const offenders = files.filter((f) => !f.endsWith('NumberInput.svelte') && /type="number"/.test(markup(f))).map(rel);
  assert.deepEqual(offenders, []);
});
