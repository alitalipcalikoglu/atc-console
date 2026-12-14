import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AlertWebhook } from '../src/lib/client/alert-webhook.js';

test('AlertWebhook: https only, empty means none', () => {
  for (const ok of ['', '  ', 'https://hooks.example.com/status', ' HTTPS://h.example.com/x?y=1 ']) assert.equal(AlertWebhook.valid(ok), true, ok);
  for (const bad of ['http://hooks.example.com/status', 'https://', 'https:// x.example.com', 'ftp://x.example.com', 'hooks.example.com', `https://h.example.com/${'a'.repeat(2000)}`]) assert.equal(AlertWebhook.valid(bad), false, bad);
});

test('MonitorForm blocks submit and shows an inline error for a non-https alert webhook', () => {
  const src = readFileSync(new URL('../src/lib/pages/status/MonitorForm.svelte', import.meta.url), 'utf8');
  assert.match(src, /webhookOk = \$derived\(!routeOn \|\| AlertWebhook\.valid\(webhookUrl\)\)/);
  assert.match(src, /\{#if !webhookOk\}<span class="error">\{t\('stx\.routeWebhookHttps'\)\}<\/span>\{\/if\}/);
  assert.match(src, /&& webhookOk &&/, 'the form is invalid while the webhook is');
});
