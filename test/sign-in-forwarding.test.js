import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeUpstream } from './fake-upstream.js';
import { signIn, testConsole } from './helpers.js';

test('a sign-in right after a start reaches the audit service before any service page is opened', async () => {
  const upstream = await fakeUpstream();
  const t = await testConsole({ urls: { audit: upstream.url } });
  try {
    await signIn(t);
    // Shutdown drains the forwarder, so everything it was given has arrived afterwards.
    await t.app.close();
    assert.match(upstream.seen.map((r) => r.body).join(), /atc-console\.login\.succeeded/);
  } finally {
    await t.app.close();
    upstream.close();
  }
});
