/**
 * The real-Chrome checks together: the platform checks (docs, service worker, theme), the behaviour
 * scenarios and every page. Each starts its own console and browser on free ports, so they run side by
 * side; a run prints its output when it ends.
 */
import { spawn } from 'node:child_process';

const RUNS = ['verify-components.mjs', 'verify-sveltekit-m7-browser.mjs', 'verify-console-ui.mjs', 'verify-console-pages.mjs'];
const started = performance.now();
const results = await Promise.all(RUNS.map((name) => new Promise((done) => {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', `scripts/${name}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  /** @type {Buffer[]} */ const output = [];
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk));
  child.on('close', (code) => {
    console.log(`\n== ${name}: ${code === 0 ? 'passed' : `failed (${code})`} after ${Math.round((performance.now() - started) / 1000)} s\n${Buffer.concat(output).toString()}`);
    done(code === 0);
  });
})));
if (results.includes(false)) process.exitCode = 1;
