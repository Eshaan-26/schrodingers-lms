const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      try {
        const options = supabaseWorkspace(env, workspaceQueries);
        const length = Number(request.headers.get('content-length'));
        if (length > (path === '/api/upload' ? 26_500_000 : 220_000)) return json({ error: 'The submitted content is too large.' }, 413);
        const response = await handle(request, { ...options, client: request.headers.get('cf-connecting-ip') || 'site' });
        response.headers.set('X-Content-Type-Options', 'nosniff');
        return response;
      } catch (error) {
        console.error(error);
        return json({ error: 'The Supabase workspace is unavailable.' }, 503);
      }
    }
    if (!Object.hasOwn(siteAssets, path)) return new Response('Page not found', { status: 404 });
    const asset = siteAssets[path];
    const body = request.method === 'HEAD' ? null : asset[2] === 'base64' ? Uint8Array.from(atob(asset[0]), char => char.charCodeAt(0)) : asset[0];
    return new Response(body, { headers: {
      'Content-Type': asset[2] ? asset[1] : asset[1] + '; charset=utf-8',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin'
    } });
  }
};
