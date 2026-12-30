import { readFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { LogFields } from '@atc-web/atc-service-core/log-fields';
import { ConfigError } from './src/config.js';
import { ServiceClients } from './src/services/clients.js';
import { CONSOLE_UPLOAD_LIMIT_BYTES } from './src/services/upload-stream.js';
import { Runtime } from './src/lib/server/runtime.js';

// Before the configuration is read there is nothing in flight worth waiting for.
const FORCE_EXIT_FALLBACK_MS = 30_000;
process.env.BODY_SIZE_LIMIT ??= String(CONSOLE_UPLOAD_LIMIT_BYTES);
const { handler } = await import('./build/handler.js');

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

let runtime;
let server;
let shutdownPromise;

/**
 * Shutdown order: stop accepting (idle keep-alive connections are closed, in-flight requests finish,
 * new requests get 503), drain the console log to the audit service, close the database, exit.
 * The force-exit budget is derived from the longest service call the console can have in flight
 * (`Config.forceExitMs`); PM2's `kill_timeout` exceeds it.
 * @param {string} reason
 * @param {number} [exitCode] 1 when the process is leaving because of a fault, so the supervisor records it as such.
 */
async function shutdown(reason, exitCode = 0) {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    runtime?.log.info({ reason }, 'shutting down');
    const budget = runtime ? runtime.config.forceExitMs(ServiceClients.longestInFlightMs(runtime.config.serviceTimeoutMs)) : FORCE_EXIT_FALLBACK_MS;
    const forceExit = setTimeout(() => {
      runtime?.log.error({ budgetMs: budget }, 'shutdown timed out, exiting');
      server?.closeAllConnections?.();
      process.exit(1);
    }, budget).unref();
    try {
      runtime?.beginShutdown();
      server?.closeIdleConnections?.();
      if (server?.listening) await close(server);
      await runtime?.finishShutdown();
      clearTimeout(forceExit);
      runtime?.log.info('shutdown complete');
      process.exit(exitCode);
    } catch (err) {
      clearTimeout(forceExit);
      runtime?.log.error({ err }, 'shutdown failed');
      process.exit(1);
    }
  })();
  return shutdownPromise;
}

process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });
process.on('unhandledRejection', (reason) => {
  runtime?.log.fatal({ err: reason }, 'unhandled rejection');
  void shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (err) => {
  runtime?.log.fatal({ err }, 'uncaught exception');
  process.exit(1);
});

try {
  runtime = Runtime.initialize({ start: false });
  server = runtime.config.tls
    ? createHttpsServer({
      cert: readFileSync(runtime.config.tls.certPath),
      key: readFileSync(runtime.config.tls.keyPath),
      minVersion: 'TLSv1.2',
    }, handler)
    : createHttpServer(handler);
  await listen(server, runtime.config.port, runtime.config.host);
  runtime.start();
  runtime.log.info({ tls: runtime.config.tls !== null }, runtime.config.tls
    ? 'serving HTTPS'
    : 'serving plain HTTP, terminate TLS at a reverse proxy');
  if (process.send) process.send('ready');
} catch (err) {
  await runtime?.finishShutdown();
  if (err instanceof ConfigError) console.error(`configuration error: ${err.message}`);
  else console.error(LogFields.error(err));
  process.exit(1);
}
