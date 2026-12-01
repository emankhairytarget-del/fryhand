import {createHandler} from '../supabase/functions/join-waitlist/handler.mjs';

// Public registration endpoint; contacts remain private in Supabase. Secrets
// are read only in this server function and never written into the static site.
export default async function waitlist(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  if(!['POST','OPTIONS'].includes(req.method)){res.setHeader('Allow','POST, OPTIONS');res.statusCode=405;res.end(JSON.stringify({ok:false}));return;}
  const site=new URL(process.env.SITE_URL||'https://freehandstore.com').origin;
  const origins=new Set([site,'https://www.freehandstore.com',...(process.env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]);
  if(process.env.VERCEL_URL)origins.add('https://'+process.env.VERCEL_URL);
  const headers=new Headers();
  for(const [name,value]of Object.entries(req.headers||{}))if(typeof value==='string'&&!['host','content-length','connection','x-real-ip'].includes(name.toLowerCase()))headers.set(name,value);
  // Vercel supplies this forwarded address. Do not trust a client x-real-ip.
  if(process.env.VERCEL && req.headers['x-forwarded-for'])headers.set('x-real-ip',String(req.headers['x-forwarded-for']).split(',')[0].trim());
  let raw;try{const body=req.body;raw=typeof body==='string'?body:body?JSON.stringify(body):'';}catch{res.statusCode=400;res.end(JSON.stringify({ok:false}));return;}
  if(Buffer.byteLength(raw)>4096){res.statusCode=413;res.end(JSON.stringify({ok:false}));return;}
  if(!raw&&req.method==='POST'){
    const chunks=[];let size=0;
    for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>4096){res.statusCode=413;res.end(JSON.stringify({ok:false}));return;}chunks.push(Buffer.from(chunk));}
    raw=Buffer.concat(chunks).toString('utf8');
  }
  const handler=createHandler({env:name=>name==='ALLOWED_ORIGINS'?[...origins].join(','):process.env[name]});
  const request=new Request(site+'/api/waitlist',{method:req.method,headers,...(req.method==='POST'?{body:raw}:{})});
  const response=await handler(request);res.statusCode=response.status;
  response.headers.forEach((value,name)=>res.setHeader(name,value));res.end(await response.text());
}
