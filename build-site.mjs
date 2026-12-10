import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';

const assets = {};
const files = [['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/styles.css','styles.css','text/css'],['/mark.svg','mark.svg','image/svg+xml']];
for (const [path, file, type] of files) assets[path] = [await readFile('public/' + file, 'utf8'), type];
assets['/seminar-room.jpg'] = [(await readFile('public/seminar-room.jpg')).toString('base64'), 'image/jpeg', 'base64'];
const seed = await readFile('seed.mjs','utf8');
const api = await readFile('api.mjs','utf8');
const worker = await readFile('worker.mjs','utf8');
const supabase = await readFile('supabase-workspace.mjs','utf8');
const queries = await readFile('supabase/queries.json','utf8');
const bundle = 'const siteAssets = ' + JSON.stringify(assets) + ';\n' + seed.replace(/^export /gm,'') +
  '\n' + api.replace(/^import [^\r\n]*\r?\n/gm,'').replace(/^export /gm,'') + '\nconst workspaceQueries = ' + queries + ';\n' + supabase.replace(/^export /gm,'') + '\n' + worker;
await mkdir('dist/server', { recursive:true });
await mkdir('dist/.openai', { recursive:true });
await writeFile('dist/server/index.js',bundle);
await copyFile('deploy/sites-hosting.json','dist/.openai/hosting.json');

console.log('Built Capacity Connect Worker');
