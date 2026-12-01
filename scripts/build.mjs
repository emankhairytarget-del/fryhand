import {cp,readFile,writeFile,readdir,rename,rm,mkdir} from 'node:fs/promises';
import {resolve,join,basename,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=join(root,'site'),output=join(root,'dist');
const production=process.argv.includes('--production')||process.env.VERCEL_ENV==='production';
const canonical=new URL(process.env.SITE_URL||'https://freehandstore.com');
if(canonical.protocol!=='https:'||canonical.pathname!=='/'||canonical.search||canonical.hash)throw new Error('SITE_URL must be an HTTPS origin without path, query or fragment.');
const external=process.env.WAITLIST_ENDPOINT||'';
if(external&&new URL(external).protocol!=='https:')throw new Error('WAITLIST_ENDPOINT must use HTTPS.');
const backendReady=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','WAITLIST_RATE_SALT'].every(k=>!!process.env[k]);
if(process.env.SUPABASE_URL&&new URL(process.env.SUPABASE_URL).protocol!=='https:')throw new Error('SUPABASE_URL must use HTTPS.');
if(production&&!external&&!backendReady)throw new Error('Production registration is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and WAITLIST_RATE_SALT in Vercel, or configure a deployed WAITLIST_ENDPOINT. No production build was released.');
const endpoint=external||(backendReady?'/api/waitlist':'');
await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});await cp(source,output,{recursive:true});
await writeFile(join(output,'config.js'),`window.FREEHAND_CONFIG=Object.freeze(${JSON.stringify({waitlistEndpoint:endpoint})});\n`);
async function walk(dir){const entries=await readdir(dir,{withFileTypes:true});const files=[];for(const e of entries)files.push(...(e.isDirectory()?await walk(join(dir,e.name)):[join(dir,e.name)]));return files;}
const files=await walk(output),mapping=new Map();
// Fingerprint only media files referenced by the website. HTML/scripts remain
// source-readable; generated asset references are updated consistently.
for(const file of files.filter(f=>f.startsWith(join(output,'assets')+'/'))){
 const bytes=await readFile(file);const ext=extname(file),name=basename(file,ext),hash=createHash('sha256').update(bytes).digest('hex').slice(0,12);
 const relative=file.slice(output.length+1),hashed=relative.slice(0,-ext.length)+'.'+hash+ext;
 await rename(file,join(output,hashed));mapping.set(relative,hashed);
}
function rewrite(text){for(const [from,to]of mapping)text=text.split(from).join(to);return text;}
for(const file of files.filter(f=>/\.(html|css|js|json|xml|txt)$/.test(f)&&!f.startsWith(join(output,'assets')+'/'))){
 let content=await readFile(file,'utf8');content=rewrite(content).replaceAll('https://freehandstore.com',canonical.origin);await writeFile(file,content);
}
// Kit illustrations are selected by ID in the dialog. Keep the source IDs in a
// generated lookup so dynamic references get the same fingerprinted paths.
const kitAssets=Object.fromEntries(['ceramic','clothes','charms'].map(k=>[k,mapping.get(`assets/${k}.svg`)]));
const app=join(output,'app.js');await writeFile(app,`const FREEHAND_KIT_ASSETS=${JSON.stringify(kitAssets)};\n`+(await readFile(app,'utf8')).replace('assets/${k.image}.svg','${FREEHAND_KIT_ASSETS[k.image]}'));
for(const name of ['app.js','motion.js','waitlist-client.js','style.css','config.js']){
 const file=join(output,name),content=await readFile(file),ext=extname(name),hash=createHash('sha256').update(content).digest('hex').slice(0,12),hashed=name.slice(0,-ext.length)+'.'+hash+ext;
 await rename(file,join(output,hashed));for(const page of (await walk(output)).filter(f=>f.endsWith('.html'))){let html=await readFile(page,'utf8');html=html.replaceAll(`"${name}"`,`"${hashed}"`);await writeFile(page,html);}
}
const robots=process.env.VERCEL_ENV==='preview'?'User-agent: *\nDisallow: /\n':`User-agent: *\nAllow: /\nSitemap: ${canonical.origin}/sitemap.xml\n`;
await writeFile(join(output,'robots.txt'),robots);
await writeFile(join(output,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${canonical.origin}/</loc></url></urlset>\n`);
await writeFile(join(root,'build-report.json'),JSON.stringify({target:production?'production':'preview',canonical:canonical.origin,registrationConfigured:!!endpoint,hashedAssetCount:mapping.size},null,2)+'\n');
console.log(`Built ${production?'production':'preview'} assets. Registration: ${endpoint?'configured':'not connected (preview only)'}.`);
