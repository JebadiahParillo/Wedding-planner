#!/usr/bin/env node
// Serves app/ and the sync endpoint on http://localhost:4173/, the way the
// Cloudflare Worker does, with plans kept in memory. Used by npm run serve and
// the end-to-end tests. Usage: node scripts/serve.js [port]
import { createServer } from 'node:http';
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

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const response = await worker.fetch(new Request(`http://localhost:${port}${req.url}`,
    { method: req.method, body }), env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`http://localhost:${port}/`));
