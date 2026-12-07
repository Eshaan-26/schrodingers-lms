import { googleAuth } from './google-auth.mjs';

const workspaceEncoder = new TextEncoder();
const workspaceHex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const passwordProof = async password => workspaceHex(await crypto.subtle.digest('SHA-256', workspaceEncoder.encode('capacity-password-v1:' + password)));
const normalized = statement => statement.trim().replace(/\s+/g, ' ');
const chunkSize = 1024 * 1024;

export function supabaseWorkspace(env, queries) {
  const projectUrl = new URL(env.CAPACITY_SUPABASE_URL);
  if (projectUrl.protocol !== 'https:' || !projectUrl.hostname.endsWith('.supabase.co')) throw new Error('A valid Supabase project URL is required.');
  const key = env.CAPACITY_SUPABASE_PUBLISHABLE_KEY;
  const secret = env.CAPACITY_SUPABASE_SECRET;
  if (!key || !/^[a-f0-9]{64}$/.test(secret || '')) throw new Error('The Supabase workspace credentials are missing.');
  const rpcUrl = new URL('/rest/v1/rpc/capacity_workspace', projectUrl);
  async function rpc(operation, args) {
    const response = await fetch(rpcUrl, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_secret: secret, operation, arguments_json: args }) });
    if (!response.ok) {
      const code = (await response.json().catch(() => ({}))).code || response.status;
      const error = new Error('Supabase workspace request failed (' + code + ').');
      error.code = code;
      throw error;
    }
    return response.json();
  }
  function query(mode, sql, args) {
    const entry = queries[normalized(sql)];
    if (!entry || entry.mode !== mode) throw new Error('Unregistered workspace query.');
    return rpc(entry.operation, args);
  }
  const db = {
    one: (sql, ...args) => query('one', sql, args),
    all: (sql, ...args) => query('all', sql, args),
    run: (sql, ...args) => query('run', sql, args)
  };
  const files = {
    async put(id, file) {
      try {
        for (let offset = 0, part = 0; offset < file.size; offset += chunkSize, part++) {
          const bytes = new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          await rpc('file_write', [id, part, btoa(binary)]);
        }
      } catch (error) {
        await rpc('file_delete', [id]).catch(() => {});
        throw error;
      }
    },
    async get(id, size) {
      const chunks = Math.ceil(size / chunkSize);
      if (!chunks) return null;
      let part = 0;
      return new ReadableStream({
        async pull(controller) {
          if (part === chunks) { controller.close(); return; }
          try {
            const encoded = await rpc('file_read', [id, part++]);
            if (typeof encoded !== 'string') throw new Error('A resource chunk is missing.');
            controller.enqueue(Uint8Array.from(atob(encoded), char => char.charCodeAt(0)));
          } catch (error) { controller.error(error); }
        }
      });
    },
    delete: id => rpc('file_delete', [id])
  };
  return {
    db, files, demo: false,
    google: googleAuth({ projectUrl, key, secret, origin: env.CAPACITY_GOOGLE_ORIGIN }),
    hashPassword: async password => rpc('password_hash', [await passwordProof(password)]),
    verifyPassword: async (password, stored) => rpc('password_verify', [await passwordProof(password), stored || null])
  };
}
