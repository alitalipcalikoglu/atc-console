import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

// The runtime image copies the server-side sources one by one (no build tools, no tests). A new
// module imported by the server that is missing from the Dockerfile only fails inside the container
// (regression: src/db-health.js was imported by runtime.js and left out, the release check found it).
const ROOT = resolve(import.meta.dirname, '..');

/** Paths the last (runtime) stage copies from the build context, relative to the repo root. */
function copiedPaths() {
  const lines = readFileSync(join(ROOT, 'Dockerfile'), 'utf8').split('\n');
  const lastFrom = lines.map((l, i) => (/^FROM /.test(l) ? i : -1)).filter((i) => i >= 0).at(-1) ?? 0;
  const out = [];
  for (const line of lines.slice(lastFrom)) {
    const m = /^COPY (.*) (\S+)$/.exec(line.trim());
    if (!m || m[1].startsWith('--from=')) continue;
    out.push(...m[1].split(/\s+/));
  }
  return out;
}

/** Every local module reachable from the given entry files through static imports. @param {string[]} entries */
function reachable(entries) {
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = /** @type {string} */ (queue.pop());
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/^import\s[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)) {
      const target = resolve(dirname(file), m[1]);
      if (target.startsWith(join(ROOT, 'src'))) queue.push(target);
    }
  }
  return [...seen];
}

test('Dockerfile runtime stage copies every src module the server imports', () => {
  const copied = copiedPaths();
  const covered = (/** @type {string} */ rel) => copied.some((c) => c === rel || (statSync(join(ROOT, c), { throwIfNoEntry: false })?.isDirectory() && rel.startsWith(`${c}/`)));
  const files = reachable([join(ROOT, 'server.mjs'), join(ROOT, 'src/lib/server/runtime.js'), join(ROOT, 'scripts/admin.js')]).filter((f) => f.startsWith(join(ROOT, 'src')));
  const missing = files.map((f) => relative(ROOT, f)).filter((rel) => !covered(rel));
  assert.deepEqual(missing, [], 'add these to the Dockerfile COPY lines of the runtime stage');
});
