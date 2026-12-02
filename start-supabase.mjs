import { createHash, randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { readFile } from 'node:fs/promises';
import { supabaseWorkspace } from './supabase-workspace.mjs';

const project = 'https://ehhikjlcaoifosniymot.supabase.co';
const publishableKey = 'sb_publishable_5v6qE4iDhdpHjr2Z_167Ag_OWzkt4lB';
const secret = randomBytes(32).toString('hex');
const hash = createHash('sha256').update(secret).digest('hex');
const terminal = createInterface({ input: process.stdin, output: process.stdout });

console.log('Capacity Connect local Supabase preview');
console.log('Open your project in Supabase, select SQL Editor, and run this statement:');
console.log('');
console.log(`INSERT INTO capacity_private.workspace_host_keys (name, secret_hash)
VALUES ('local-preview', '${hash}')
ON CONFLICT (name) DO UPDATE SET secret_hash = excluded.secret_hash;`);
console.log('');
await terminal.question('After Supabase reports success, press Enter here to start the app. ');
terminal.close();
process.env.CAPACITY_SUPABASE_URL = project;
process.env.CAPACITY_SUPABASE_PUBLISHABLE_KEY = publishableKey;
process.env.CAPACITY_SUPABASE_SECRET = secret;
process.env.CAPACITY_HOST = '127.0.0.1';
process.env.CAPACITY_ORIGIN = 'http://127.0.0.1:' + (process.env.PORT || '4173');
const queries = JSON.parse(await readFile(new URL('./supabase/queries.json', import.meta.url), 'utf8'));
try {
  await supabaseWorkspace(process.env, queries).db.one('SELECT id FROM users WHERE email = ?', 'admin@capacityconnect.test');
} catch {
  console.error('Could not connect. Check that the SQL ran in the correct Supabase project, then rerun this command.');
  process.exit(1);
}
await import('./server.mjs');
