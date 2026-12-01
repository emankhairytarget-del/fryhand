import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=join(root,'dist');
const html=await readFile(join(dist,'index.html'),'utf8');
for(const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
 const path=match[1];if(path==='/'||/^https?:|^data:|^mailto:/.test(path))continue;
 assert((await stat(join(dist,path))).isFile(),`Missing ${path}`);
}
const files=await readdir(dist);assert(!files.includes('.openai'));assert(!files.some(n=>n.startsWith('.env')));
const configName=files.find(n=>/^config\.[a-f0-9]+\.js$/.test(n));assert(configName);
const config=await readFile(join(dist,configName),'utf8');
assert(!config.includes('SUPABASE_SERVICE_ROLE_KEY'));assert(!/sb_secret_|eyJ[a-zA-Z0-9_-]{40}/.test(config));
const appName=files.find(n=>/^app\.[a-f0-9]+\.js$/.test(n)),app=await readFile(join(dist,appName),'utf8');
assert(!app.includes('assets/${k.image}.svg'),'Dynamic kit assets must use hashed lookup');
for(const match of app.matchAll(/assets\/[\w.-]+\.(?:svg|webp)/g))assert((await stat(join(dist,match[0]))).isFile(),`Missing dynamic asset ${match[0]}`);
assert(html.includes('rel="canonical"'));assert(html.includes('og:image'));assert(html.includes('name="viewport"'));
assert((await readFile(join(root,'vercel.json'),'utf8')).includes('freehandstore.com'));
let startupBytes=Buffer.byteLength(html);
for(const file of files.filter(n=>/\.(js|css)$/.test(n)))startupBytes+=(await stat(join(dist,file))).size;
assert(startupBytes<130000,`HTML + scripts + CSS budget exceeded: ${startupBytes}`);
console.log(`Build checks passed: linked and dynamic assets, fingerprinting, metadata, secret separation. HTML + JS + CSS: ${startupBytes} bytes.`);
