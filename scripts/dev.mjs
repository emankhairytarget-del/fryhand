import http from 'node:http';
import {readFile,stat,watch} from 'node:fs';
import {promisify} from 'node:util';
import {resolve,extname,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import waitlist from '../api/waitlist.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),output=join(root,'dist');
function build(){execFileSync(process.execPath,[join(root,'scripts/build.mjs')],{stdio:'inherit'});}
build();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.gif':'image/gif','.xml':'application/xml','.txt':'text/plain; charset=utf-8'};
const read=promisify(readFile),info=promisify(stat);
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/waitlist'){await waitlist(req,res);return;}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
  const path=resolve(output,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!path.startsWith(output+'/')){res.writeHead(403);res.end();return;}
  const file=(await info(path)).isDirectory()?join(path,'index.html'):path;
  const bytes=await read(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(req.method==='HEAD'?null:bytes);
 }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
}).listen(Number(process.env.PORT||4173),'0.0.0.0',()=>console.log('Freehand preview ready.'));
let timer;watch(join(root,'site'),{recursive:true},()=>{clearTimeout(timer);timer=setTimeout(()=>{try{build();}catch{console.error('Build failed. Fix the source and save again.');}},150);});
