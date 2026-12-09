#!/usr/bin/env node
// Serves app/ and the sync endpoint on http://localhost:4173/, the way the
// Cloudflare Worker does, with plans kept in memory. Used by npm run serve and
// the end-to-end tests. Usage: node scripts/serve.js [port]
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import worker, { PlanStore } from '../server/worker.js';
import { memoryPlans } from '../server/memory.js';

const root = new URL('../app/', import.meta.url).pathname;
const port = Number(process.argv[2] || 4173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

const ASSETS = {
  async fetch(request) {
    let path = decodeURIComponent(new URL(request.url).pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) return new Response('Not found', { status: 404 });
    try {
      return new Response(await readFile(file),
        { headers: { 'content-type': types[extname(file)] || 'application/octet-stream' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  },
};
const env = { ASSETS, PLANS: memoryPlans(PlanStore) };
const ID = /^\/sync\/([0-9a-f]{32})$/;

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const response = await worker.fetch(new Request(`http://localhost:${port}${req.url}`,
    { method: req.method, body }), env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});

// Live updates (#25). Cloudflare upgrades the socket inside the Durable
// Object; here the server does the handshake and hands the Durable Object a
// socket that writes text frames. Only server-to-phone messages are needed,
// so frames from the phone are ignored.
server.on('upgrade', (req, socket) => {
  const match = new URL(req.url, 'http://x').pathname.match(ID);
  if (!match || req.headers.upgrade !== 'websocket') return socket.destroy();
  const accept = createHash('sha1')
    .update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n'
    + `Connection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const ws = {
    closed: false,
    send(text) {
      const data = Buffer.from(text);
      const head = data.length < 126 ? Buffer.from([0x81, data.length])
        : Buffer.from([0x81, 126, data.length >> 8, data.length & 255]);
      socket.write(Buffer.concat([head, data]));
    },
  };
  const gone = () => { ws.closed = true; };
  socket.on('close', gone).on('error', gone).on('data', () => {});
  env.PLANS.get(env.PLANS.idFromName(match[1])).ctx.acceptWebSocket(ws);
});

server.listen(port, () => console.log(`http://localhost:${port}/`));
