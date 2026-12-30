import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PageRoutes } from '../scripts/lib/page-routes.mjs';

test('page coverage: every route of the console is opened by the browser run, and no entry is left without a route', () => {
  const routes = PageRoutes.discover();
  assert.ok(routes.length >= 67, `expected the scan to see the console's pages, saw ${routes.length}`);
  assert.deepEqual(Object.keys(PageRoutes.TABLE).sort(), routes, 'keep scripts/lib/page-routes.mjs in step with src/routes');
  for (const route of routes) assert.ok(!PageRoutes.path(route).includes('['), `${route}: a parameter has no value`);
});
