import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';

const assets = {};
const files = [['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/styles.css','styles.css','text/css'],['/mark.svg','mark.svg','image/svg+xml']];
for (const [path, file, type] of files) assets[path] = [await readFile('public/' + file, 'utf8'), type];
const seed = await readFile('seed.mjs','utf8');
const api = await readFile('api.mjs','utf8');
const worker = await readFile('worker.mjs','utf8');
const bundle = 'const siteAssets = ' + JSON.stringify(assets) + ';\n' + seed.replace(/^export /gm,'') +
  '\n' + api.replace(/^import .*\n/gm,'').replace(/^export /gm,'') + '\n' + worker;
const migrations = 'dist/.openai/drizzle';
await mkdir('dist/server', { recursive:true });
await mkdir(migrations + '/meta', { recursive:true });
await writeFile('dist/server/index.js',bundle);
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
const schema = await readFile('schema.sql','utf8');
await writeFile(migrations + '/0000_initial.sql', schema.replace(/;\s*(?=CREATE TABLE)/g,';\n--> statement-breakpoint\n'));
await writeFile(migrations + '/meta/_journal.json',JSON.stringify({
  version:'7',dialect:'sqlite',entries:[{idx:0,version:'6',when:1796210000000,tag:'0000_initial',breakpoints:true}]
}));
console.log('Built Capacity Connect Worker');
