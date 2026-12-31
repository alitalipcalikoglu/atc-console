// @ts-nocheck -- this test supplies Svelte's compile-time `$state` rune at runtime.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Changes } from '../src/lib/client/changes.js';
import { KeyFields } from '../src/lib/client/key-fields.js';

let EnvDrafts;
before(async () => {
  globalThis.$state = (value) => value;
  globalThis.$state.raw = (value) => value;
  globalThis.$state.snapshot = (value) => structuredClone(value);
  ({ EnvDrafts } = await import(`../src/lib/client/${'env-drafts.svelte.js'}`)); // a computed path keeps the rune module out of the plain type check
});
after(() => { delete globalThis.$state; });

const env = (over = {}) => ({ enabled: true, version: 1, value: true, offValue: false, percentage: 100, rules: [], variations: [], ...over });

test('a flag read again keeps unsaved edits and names the ones changed underneath', () => {
  const drafts = new EnvDrafts();
  drafts.read({ prod: env(), dev: env() });
  drafts.at('prod').percentage = 25;
  drafts.read({ prod: env({ version: 2, offValue: true }), dev: env({ version: 2, percentage: 5 }) });
  assert.deepEqual([drafts.at('prod').percentage, drafts.at('prod').offValue, drafts.at('dev').percentage], [25, true, 5]);
  assert.deepEqual([drafts.changes('prod'), drafts.conflicts('prod'), drafts.dirty('dev')], [{ percentage: 25 }, [], false]);
  drafts.read({ prod: env({ version: 3, offValue: true, percentage: 50 }), dev: env() });
  assert.deepEqual([drafts.at('prod').percentage, drafts.conflicts('prod')], [25, ['percentage']]);
  drafts.discard('prod');
  assert.deepEqual([drafts.at('prod').percentage, drafts.conflicts('prod'), drafts.dirty('prod')], [50, [], false]);
});

test('a save is refused only for an edited field that has a newer stored value', () => {
  const drafts = new EnvDrafts();
  drafts.read({ prod: env() });
  drafts.at('prod').percentage = 25;
  assert.equal(drafts.overtaken('prod', env({ offValue: true })), false);
  assert.equal(drafts.overtaken('prod', env({ percentage: 25 })), false);
  assert.equal(drafts.overtaken('prod', env({ percentage: 60 })), true);
  drafts.saved('prod', drafts.changes('prod'));
  assert.equal(drafts.dirty('prod'), false);
});

test('a content key merge keeps typed text, follows the rest and refuses to overwrite a newer value', () => {
  const ns = { locales: [{ locale: 'en' }, { locale: 'tr' }] };
  const opened = KeyFields.of({ description: 'd', values: { en: 'Hello', tr: 'Selam' } }, ns);
  const typed = new KeyFields('d', { en: 'Hi', tr: 'Selam' }, opened.assignees);
  const stored = KeyFields.of({ description: 'd', values: { en: 'Howdy', tr: 'Merhaba' } }, ns);
  const merged = Changes.merge(typed.flat(), opened.flat(), stored.flat());
  assert.deepEqual([KeyFields.from(merged.draft).values, merged.conflicts], [{ en: 'Hi', tr: 'Merhaba' }, ['en']]);
  assert.equal(stored.overtook(opened, { values: { en: 'Hi' } }), true);
  assert.equal(KeyFields.of({ description: 'd', values: { en: 'Hello', tr: 'Merhaba' } }, ns).overtook(opened, { values: { en: 'Hi' } }), false);
  assert.equal(stored.overtook(opened, { description: 'mine' }), false);
});
