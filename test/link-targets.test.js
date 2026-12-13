import test from 'node:test';
import assert from 'node:assert/strict';
import { LinkTargets } from '../src/lib/client/link-targets.js';

test('targets: the editor round trip is stable, so an unchanged list is not resent on edit', () => {
  const stored = [
    { url: 'https://example.com/tr', weight: 70, match: { country: ['TR'] } },
    { url: 'https://m.example.com', weight: 30, match: { device: 'mobile', lang: ['tr', 'en'] } },
    { url: 'https://example.com/all', weight: 5 },
  ];
  const normal = LinkTargets.toApi(LinkTargets.fromApi(stored));
  assert.deepEqual(normal[0].match, { country: 'TR' });
  assert.deepEqual(normal[1].match, { device: 'mobile', lang: ['tr', 'en'] });
  assert.equal('match' in normal[2], false);
  assert.deepEqual(LinkTargets.toApi(LinkTargets.fromApi(normal)), normal);
});

test('targets: check names the first problem', () => {
  const ok = { ...LinkTargets.blank(), url: 'https://a.example' };
  assert.equal(LinkTargets.check([ok]), null);
  assert.equal(LinkTargets.check([{ ...ok, url: 'ftp://x' }])?.key, 'sl.targetUrlBad');
  assert.equal(LinkTargets.check([{ ...ok, weight: '0' }])?.key, 'sl.targetWeightBad');
  assert.equal(LinkTargets.check([{ ...ok, country: 'TUR' }])?.key, 'sl.targetCountryBad');
  assert.equal(LinkTargets.check([{ ...ok, device: 'tablet' }])?.key, 'sl.targetDeviceBad');
  assert.equal(LinkTargets.check([{ ...ok, lang: 't' }])?.key, 'sl.targetLangBad');
  assert.equal(LinkTargets.check(Array.from({ length: 21 }, () => ok))?.key, 'sl.targetsMax');
});
