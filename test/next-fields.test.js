import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ExportSources } from '../src/lib/client/export-sources.js';
import { Suppression } from '../src/lib/client/suppression.js';

const page = (/** @type {string} */ name) => readFileSync(new URL(`../src/lib/pages/${name}`, import.meta.url), 'utf8');

test('a bounce over an opt-out is told apart, so one removal is not read as allowing mail', () => {
  const optOut = { reason: 'unsubscribe', at: '2026-01-01T00:00:00Z' };
  assert.equal(Suppression.underneath({ reason: 'hard_bounce', optOut }), optOut);
  assert.equal(Suppression.underneath({ reason: 'manual', optOut }), optOut);
  assert.equal(Suppression.underneath({ reason: 'unsubscribe', optOut }), null);
  assert.equal(Suppression.underneath({ reason: 'hard_bounce', optOut: null }), null);
  assert.match(page('notify/Suppressions.svelte'), /notify\.supRemoveOverOptOut[\s\S]*/);
  assert.match(page('notify/Suppressions.svelte'), /notify\.supOptOutLeft/);
});

test('a restore that set the damaged database aside says where', () => {
  assert.match(page('backup/BackupDetail.svelte'), /r\.damagedCopy/);
  assert.match(page('backup/BackupDetail.svelte'), /bk\.damagedCopy/);
});

test('changed times of a running series are said to apply once', () => {
  assert.match(page('status/MaintenanceForm.svelte'), /\{#if onceOnly\}[\s\S]*stx\.mntOnceOnly/);
});

test('which export sources are personal comes from the service', () => {
  const sources = [{ id: 'a', label: 'A', personal: false }, { id: 'atc-media', label: 'Files', personal: true }];
  assert.deepEqual(ExportSources.personalNames(sources), ['Files']);
  assert.deepEqual([ExportSources.needsAdminKey(sources, 'a'), ExportSources.needsAdminKey(sources, 'atc-media'), ExportSources.needsAdminKey(sources, 'gone')], [false, true, true]);
});
