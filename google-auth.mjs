const oauthCookie = 'capacity_google';
const oauthPath = '/api/auth/google/callback';
const oauthLifetime = 600;
const oauthBytes = new TextEncoder();
const oauthToken = () => oauthBase64(crypto.getRandomValues(new Uint8Array(32)));
const oauthBase64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const oauthHash = async data => oauthBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', oauthBytes.encode(data))));
const oauthSame = (a, b) => a.length === b.length && a.split('').reduce((difference, char, i) => difference | (char.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

export function googleAuth({ projectUrl, key, secret, origin }) {
  if (!origin) return null;
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== 'https:') throw new Error('Google sign-in requires an exact HTTPS origin.');
  const signingKey = () => crypto.subtle.importKey('raw', oauthBytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sign = async value => oauthBase64(new Uint8Array(await crypto.subtle.sign('HMAC', await signingKey(), oauthBytes.encode(value))));
  const authHeaders = { apikey: key };
  const makeCookie = (value, seconds) => oauthCookie + '=' + value + '; Path=' + oauthPath + '; Max-Age=' + seconds + '; HttpOnly; Secure; SameSite=Lax';
  return {
    origin,
    async available() {
      try {
        const response = await fetch(new URL('/auth/v1/settings', projectUrl), { headers: authHeaders, signal: AbortSignal.timeout(3000) });
        return response.ok && (await response.json()).external?.google === true;
      } catch { return false; }
    },
    clearCookie: makeCookie('', 0),
    async begin(mode, session) {
      const verifier = oauthToken();
      const until = Math.floor(Date.now() / 1000) + oauthLifetime;
      const sessionBinding = mode === 'link' ? await oauthHash(session) : '-';
      const data = [verifier, mode, until, sessionBinding].join('.');
      const authorize = new URL('/auth/v1/authorize', projectUrl);
      authorize.search = new URLSearchParams({ provider: 'google', redirect_to: origin + oauthPath, code_challenge: await oauthHash(verifier), code_challenge_method: 's256', prompt: 'select_account' }).toString();
      return { location: authorize.href, cookie: makeCookie(data + '.' + await sign(data), oauthLifetime) };
    },
    async complete(request, session) {
      const query = new URL(request.url).searchParams;
      const code = query.get('code');
      const value = request.headers.get('cookie')?.match(/(?:^|;\s*)capacity_google=([^;]+)(?:;|$)/)?.[1];
      if (!code || code.length > 512 || !value || value.length > 200) return null;
      const parts = value.split('.');
      const [verifier, mode, expiration, binding, signature] = parts;
      if (parts.length !== 5 || !/^[A-Za-z0-9_-]{43}$/.test(verifier) ||
          !['link', 'login'].includes(mode) || !/^\d{10}$/.test(expiration) ||
          Number(expiration) < Math.floor(Date.now() / 1000) ||
          !oauthSame(signature, await sign(parts.slice(0, 4).join('.'))) ||
          (mode === 'link' && (!session || binding !== await oauthHash(session)))) return null;
      const tokenUrl = new URL('/auth/v1/token?grant_type=pkce', projectUrl);
      const token = await fetch(tokenUrl, { method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier }), signal: AbortSignal.timeout(10000) });
      if (!token.ok) return null;
      const { access_token: access } = await token.json();
      if (typeof access !== 'string' || !access) return null;
      const account = await fetch(new URL('/auth/v1/user', projectUrl), {
        headers: { ...authHeaders, Authorization: 'Bearer ' + access }, signal: AbortSignal.timeout(10000)
      });
      if (!account.ok) return null;
      const user = await account.json();
      const identity = user.identities?.find(item => item.provider === 'google')?.identity_data;
      const email = typeof identity?.email === 'string' ? identity.email.trim().toLowerCase() : '';
      if (identity?.email_verified !== true || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
          typeof identity.sub !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(identity.sub)) return null;
      const name = typeof identity.full_name === 'string' ? identity.full_name.trim().slice(0, 80) : '';
      return { mode, subject: identity.sub, email, name: name || email.split('@')[0].slice(0, 80) };
    }
  };
}
