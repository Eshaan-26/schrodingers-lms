import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle, initialize, json } from './api.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const demo = !process.argv.includes('--live') && process.env.CAPACITY_MODE !== 'live';
const hostname = process.env.CAPACITY_HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const origin = new URL(process.env.CAPACITY_ORIGIN || 'http://' + hostname + ':' + port).origin;
const data = resolve(process.env.CAPACITY_DATA || join(root, 'data', demo ? 'demo' : 'live'));
const adminEmail = process.env.CAPACITY_ADMIN_EMAIL;
const adminPassword = process.env.CAPACITY_ADMIN_PASSWORD;
if (!demo && (!adminEmail || !adminPassword || adminPassword.length < 12)) {
  throw Error('Live mode requires CAPACITY_ADMIN_EMAIL and a CAPACITY_ADMIN_PASSWORD of at least 12 characters.');
}
if (demo && hostname !== '127.0.0.1' && hostname !== 'localhost') throw Error('Demo mode is restricted to loopback.');
await mkdir(join(data, 'files'), { recursive: true });
const store = new DatabaseSync(join(data, 'workspace.sqlite'));
store.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
store.exec(await readFile(join(root, 'schema.sql'), 'utf8'));
const db = {
  async one(sql, ...args) { return store.prepare(sql).get(...args); },
  async all(sql, ...args) { return store.prepare(sql).all(...args); },
  async run(sql, ...args) { return store.prepare(sql).run(...args); }
};
const files = {
  async put(id, blob) { await writeFile(join(data, 'files', id), new Uint8Array(await blob.arrayBuffer())); },
  async get(id) { return readFile(join(data, 'files', id)).catch(error => { if (error.code !== 'ENOENT') throw error; return null; }); },
  async delete(id) { await rm(join(data, 'files', id), { force: true }); }
};
const options = { db, files, demo, adminEmail: demo ? null : adminEmail, adminPassword };
await initialize(db, options);

const types = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/styles.css': ['styles.css', 'text/css'], '/mark.svg': ['mark.svg', 'image/svg+xml'] };
const assets = new Map(await Promise.all(Object.entries(types).map(async ([path, [file, type]]) => [path, [await readFile(join(root, 'public', file)), type]])));
const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
async function reply(req, res) {
  let response;
  try {
    const url = new URL(origin + (req.url?.startsWith('/') ? req.url : '/'));
    if (url.pathname.startsWith('/api/')) {
      const limit = url.pathname === '/api/upload' ? 26_500_000 : 220_000;
      if (Number(req.headers['content-length']) > limit) {
        response = json({ error: 'The submitted content is too large.' }, 413);
        req.resume();
      } else {
        let bytes = 0;
        const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(Readable.from((async function* () {
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes > limit) throw Error('Request exceeds the upload limit.');
            yield chunk;
          }
        })()));
        const request = new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' });
        response = await handle(request, { ...options, client: req.socket.remoteAddress });
      }
    } else {
      const asset = assets.get(url.pathname);
      response = asset ? new Response(req.method === 'HEAD' ? null : asset[0], { headers: { 'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' } }) : new Response('Page not found', { status: 404 });
    }
  } catch (error) {
    console.error(error);
    response = json({ error: 'The request could not be completed.' }, 500);
  }
  res.writeHead(response.status, {
    ...Object.fromEntries(response.headers),
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin'
  });
  if (response.body) Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res);
  else res.end();
}
const server = createServer(reply);
server.listen(port, hostname, () => console.log('Capacity Connect (' + (demo ? 'demo' : 'live') + ') · ' + origin));

