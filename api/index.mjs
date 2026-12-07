import { Readable } from 'node:stream';
import { handle, json } from '../api.mjs';
import { supabaseWorkspace } from '../supabase-workspace.mjs';
import queries from '../supabase/queries.json' with { type: 'json' };

export default async function serve(req, res) {
  let response;
  try {
    const url = new URL(req.url, 'https://' + req.headers.host);
    const route = url.searchParams.get('__route');
    if (route !== null) {
      url.pathname = '/api/' + route;
      url.searchParams.delete('__route');
    }
    const method = req.method || 'GET';
    let body;
    if (method !== 'GET' && method !== 'HEAD') body = Readable.toWeb(req);
    const request = new Request(url, { method, headers: req.headers, body, duplex: 'half' });
    const options = supabaseWorkspace(process.env, queries);
    const client = req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress || 'vercel';
    response = await handle(request, { ...options, client });
  } catch (error) {
    console.error(error);
    response = json({ error: 'The Supabase workspace is unavailable.' }, 503);
  }
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status, {
    ...headers,
    'X-Content-Type-Options': 'nosniff'
  });
  if (response.body) Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res);
  else res.end();
}
