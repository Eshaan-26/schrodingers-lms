const initialization = new WeakMap();
const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function bindings(env) {
  const query = (sql, args) => args.length ? env.DB.prepare(sql).bind(...args) : env.DB.prepare(sql);
  return {
    demo: true,
    hosted: true,
    db: {
      async one(sql, ...args) { return query(sql, args).first(); },
      async all(sql, ...args) { return (await query(sql, args).all()).results; },
      async run(sql, ...args) { const result = await query(sql, args).run(); return { changes: result.meta.changes }; }
    },
    files: {
      put(id, blob) { return env.BUCKET.put(id, blob); },
      async get(id) { return (await env.BUCKET.get(id))?.body; },
      delete(id) { return env.BUCKET.delete(id); }
    }
  };
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      if (!request.headers.get('oai-authenticated-user-id')) return json({ error: 'Sign in to the private Site to continue.' }, 401);
      if (!env.DB || !env.BUCKET) return json({ error: 'The hosted data bindings are unavailable.' }, 503);
      try {
        const options = bindings(env);
        if (!initialization.has(env)) {
          initialization.set(env, initialize(options.db, options).catch(error => { initialization.delete(env); throw error; }));
        }
        await initialization.get(env);
        const response = await handle(request, options);
        response.headers.set('X-Content-Type-Options', 'nosniff');
        return response;
      } catch (error) {
        console.error(error);
        return json({ error: 'The hosted workspace could not be initialized.' }, 503);
      }
    }
    const asset = siteAssets[path];
    if (!Object.hasOwn(siteAssets, path)) return new Response('Page not found', { status: 404 });
    return new Response(request.method === 'HEAD' ? null : asset[0], { headers: {
      'Content-Type': asset[1] + '; charset=utf-8',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin'
    } });
  }
};
