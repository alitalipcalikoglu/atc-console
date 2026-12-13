import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SearchTools } from '../src/lib/client/search-tools.js';

test('search tools: synonym groups round-trip through text and report the first problem', () => {
  const groups = [['tv', 'televizyon', 'smart tv'], ['kot', 'jean']];
  assert.deepEqual(SearchTools.parseGroups(SearchTools.groupsText(groups)), groups);
  assert.deepEqual(SearchTools.parseGroups('a,  b ,a\n\n  \nc, d  e'), [['a', 'b'], ['c', 'd e']], 'trimmed, de-duplicated, blank lines dropped, inner spaces folded');
  assert.equal(SearchTools.groupsProblem([['a', 'b']]), null);
  assert.deepEqual(SearchTools.groupsProblem([['a', 'b'], ['solo']]), { key: 'se.groupTooSmall', n: 2 });
  assert.deepEqual(SearchTools.groupsProblem([Array.from({ length: 21 }, (_, i) => `w${i}`)]), { key: 'se.groupTooBig', n: 1 });
  assert.deepEqual(SearchTools.groupsProblem([['a', 'x'.repeat(101)]]), { key: 'se.groupTooBig', n: 1 });
  assert.deepEqual(SearchTools.groupsProblem(Array.from({ length: 1001 }, () => ['a', 'b'])), { key: 'se.tooMany', n: 1000 });
});

test('search tools: stop-words split on commas and whitespace, one word each', () => {
  assert.deepEqual(SearchTools.parseWords('ve, ile\niçin  ve'), ['ve', 'ile', 'için']);
  assert.equal(SearchTools.wordsText(['ve', 'ile']), 've\nile');
  assert.equal(SearchTools.wordsProblem(['ve']), null);
  assert.deepEqual(SearchTools.wordsProblem(['x'.repeat(101)]), { key: 'se.wordTooLong', n: 100 });
  assert.deepEqual(SearchTools.wordsProblem(Array.from({ length: 1001 }, (_, i) => `w${i}`)), { key: 'se.tooMany', n: 1000 });
});

test('search tools: numeric filter values follow the service syntax', () => {
  assert.equal(SearchTools.filterValue('gte', '10'), 'gte:10');
  assert.equal(SearchTools.filterValue('lt', ' 2.5 '), 'lt:2.5');
  assert.equal(SearchTools.filterValue('between', '10', '20'), 'between:10,20');
  assert.equal(SearchTools.filterValue('between', '10', ''), null);
  assert.equal(SearchTools.filterValue('gt', 'abc'), null);
  assert.equal(SearchTools.filterValue('gte', ''), null);
  assert.equal(SearchTools.filterValue('eq', 'red'), 'red');
  assert.equal(SearchTools.filterValue('nope', '1'), null);
  assert.ok(SearchTools.isRange('between:1,2') && SearchTools.isRange('gt:3') && !SearchTools.isRange('red') && !SearchTools.isRange('gtx:3'));
});
