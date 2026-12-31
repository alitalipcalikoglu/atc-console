import { once } from 'node:events';
import { createServer } from 'node:http';

/** @typedef {{ method: string, url: string, body: string }} Seen */
/** @typedef {(call: Seen & { req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse }) => void} Reply */

/** @type {Reply} */
const ok = ({ res }) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); };

/** A stand-in service on a free port: records every request (raw path and body) and answers with `reply`. */
export async function fakeUpstream(reply = ok) {
  /** @type {Seen[]} */
  const seen = [];
  const server = createServer((req, res) => {
    /** @type {Buffer[]} */
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const entry = { method: req.method ?? '', url: req.url ?? '', body: Buffer.concat(chunks).toString('utf8') };
      seen.push(entry);
      reply({ ...entry, req, res });
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  return { url, seen, close: () => { server.closeAllConnections(); server.close(); } };
}
