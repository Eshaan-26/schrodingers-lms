import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle, initialize, json } from './api.mjs';
import { supabaseWorkspace } from './supabase-workspace.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const useSupabase = Boolean(process.env.CAPACITY_SUPABASE_URL);
const demo = !useSupabase && process.argv.includes('--demo');
const hostname = process.env.CAPACITY_HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const origin = new URL(process.env.CAPACITY_ORIGIN || 'http://' + hostname + ':' + port).origin;
const data = resolve(process.env.CAPACITY_DATA || join(root, 'data', demo ? 'demo' : 'live'));
const adminEmail = process.env.CAPACITY_ADMIN_EMAIL;
const adminPassword = process.env.CAPACITY_ADMIN_PASSWORD;
if (!demo && !useSupabase && (!adminEmail || !adminPassword || adminPassword.length < 12)) {
  throw Error('Set the Supabase environment settings or run node start-supabase.mjs. SQLite live mode requires an admin email and a password of at least 12 characters.');
}
if (demo && hostname !== '127.0.0.1' && hostname !== 'localhost') throw Error('Demo mode is restricted to loopback.');
async function localWorkspace() {
  await mkdir(join(data, 'files'), { recursive: true });
  const store = new DatabaseSync(join(data, 'workspace.sqlite'));
  store.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const schema = await readFile(join(root, 'schema.sql'), 'utf8');
  store.exec('BEGIN IMMEDIATE');
  try {
    const columns = store.prepare('PRAGMA table_info(courses)').all();
    if (columns.length && !columns.some(column => column.name === 'certificate_mode')) {
      store.exec("ALTER TABLE courses ADD COLUMN certificate_mode TEXT NOT NULL DEFAULT 'automatic' CHECK(certificate_mode IN ('automatic','review'))");
      store.exec(schema);
      store.exec(`INSERT INTO course_certificates(user_id,course_id,recipient,course_title,issuer,completed,issued)
        SELECT e.user_id,e.course_id,u.name,c.title,c.trainer,e.completed,e.completed
        FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE e.completed IS NOT NULL
        ON CONFLICT(user_id,course_id) DO NOTHING`);
    } else store.exec(schema);
    store.exec('COMMIT');
  } catch (error) {
    store.exec('ROLLBACK');
    throw error;
  }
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
  return options;
}
const options = useSupabase
  ? supabaseWorkspace(process.env, JSON.parse(await readFile(join(root, 'supabase', 'queries.json'), 'utf8')))
  : await localWorkspace();

const types = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/styles.css': ['styles.css', 'text/css'], '/mark.svg': ['mark.svg', 'image/svg+xml'], '/seminar-room.jpg': ['seminar-room.jpg', 'image/jpeg'] };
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
      response = asset ? new Response(req.method === 'HEAD' ? null : asset[0], { headers: { 'Content-Type': asset[1].startsWith('image/') ? asset[1] : asset[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' } }) : new Response('Page not found', { status: 404 });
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
