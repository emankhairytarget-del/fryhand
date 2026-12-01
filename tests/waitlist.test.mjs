import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createHandler} from '../supabase/functions/join-waitlist/handler.mjs';
const context={fetch,URL,AbortController,setTimeout,clearTimeout};
vm.createContext(context);vm.runInContext(await readFile(new URL('../site/waitlist-client.js',import.meta.url),'utf8'),context);
const client=context.FreehandWaitlistClient;
const config={waitlistEndpoint:'https://test-project.supabase.co/functions/v1/join-waitlist'};
const values={email:' Test@Example.com ',interest:'ceramic',language:'ar',source:'kit',consent:true,consent_version:'launch-v1'};
const envs={ALLOWED_ORIGINS:'https://freehand.example',SUPABASE_URL:'https://test-project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'TEST_ONLY_NOT_A_REAL_KEY',WAITLIST_RATE_SALT:'TEST_ONLY_SALT'};
const env=name=>envs[name];
const request=(body=values,origin='https://freehand.example')=>new Request(config.waitlistEndpoint,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
test('unconfigured preview never submits or pretends to register',async()=>{
 let called=false;await assert.rejects(client.submit(values,{}, {fetcher:()=>{called=true;}}),e=>e.code==='NOT_CONFIGURED');assert.equal(called,false);
});
test('invalid email is rejected before a network call',async()=>{
 for(const email of ['','wrong','a@@example.com','a b@example.com','a'.repeat(255)+'@x.co'])assert.equal(client.validEmail(email),false);
 await assert.rejects(client.submit({...values,email:'wrong'},config),e=>e.code==='INVALID_INPUT');
});
test('valid registration sends normalized email and consent',async()=>{
 let sent;await client.submit(values,config,{fetcher:async(url,init)=>{sent=JSON.parse(init.body);return Response.json({ok:true});}});
 assert.equal(sent.email,'test@example.com');assert.equal(sent.interest,'ceramic');assert.equal(sent.language,'ar');assert.equal(sent.consent,true);
});
test('200 without explicit backend confirmation is not success',async()=>{
 await assert.rejects(client.submit(values,config,{fetcher:async()=>Response.json({})}),e=>e.code==='REQUEST_FAILED');
});
test('rate limits and backend failures stay errors',async()=>{
 for(const [status,code] of [[429,'RATE_LIMITED'],[503,'REQUEST_FAILED']])await assert.rejects(client.submit(values,config,{fetcher:async()=>new Response('',{status})}),e=>e.code===code);
});
test('timeout is recoverable rather than a success',async()=>{
 await assert.rejects(client.submit(values,config,{timeoutMs:5,fetcher:async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))))}),e=>e.code==='TIMEOUT');
});
test('dialog cancellation aborts outstanding submission',async()=>{
 const controller=new AbortController();const result=client.submit(values,config,{signal:controller.signal,fetcher:async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))))});controller.abort();await assert.rejects(result,e=>e.name==='AbortError');
});
test('edge function accepts only the configured origin',async()=>{
 let calls=0;const handler=createHandler({env,fetcher:async()=>{calls++;}});assert.equal((await handler(request(values,'https://other.example'))).status,403);assert.equal(calls,0);
});
test('CORS preflight has exact origin, never wildcard',async()=>{
 const handler=createHandler({env});const response=await handler(new Request(config.waitlistEndpoint,{method:'OPTIONS',headers:{origin:'https://freehand.example'}}));assert.equal(response.status,204);assert.equal(response.headers.get('Access-Control-Allow-Origin'),'https://freehand.example');
});
test('edge rejects malformed payloads, bad consent, and oversized input',async()=>{
 const handler=createHandler({env});for(const body of [{...values,email:'x'},{...values,interest:'other'},{...values,consent:false},{...values,source:'unknown'},null])assert.equal((await handler(request(body))).status,400);
 assert.equal((await handler(request({...values,email:'a'.repeat(5000)}))).status,413);
});
test('edge passes private credentials only to database, returns no email',async()=>{
 let sent;const handler=createHandler({env,fetcher:async(url,init)=>{sent={url,headers:init.headers,body:JSON.parse(init.body)};return Response.json(true);}});
 const response=await handler(request());assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});assert.equal(sent.body.p_email,'test@example.com');assert.match(sent.body.p_fingerprint,/^[a-f0-9]{64}$/);assert.equal(sent.headers.apikey,envs.SUPABASE_SERVICE_ROLE_KEY);
});
test('edge reports throttling and database errors honestly',async()=>{
 for(const [upstream,status] of [[Response.json(false),429],[new Response('failure',{status:500}),503],[Response.json({}),503]]){
 const handler=createHandler({env,fetcher:async()=>upstream});assert.equal((await handler(request())).status,status);
 }
});
test('frontend and edge handler work together without sending to a real database',async()=>{
 const stored=new Map();const handler=createHandler({env,fetcher:async(url,init)=>{const row=JSON.parse(init.body);if(!stored.has(row.p_email))stored.set(row.p_email,row);return Response.json(true);}});
 const fetcher=(url,init)=>handler(new Request(url,{...init,headers:{...init.headers,origin:'https://freehand.example'}}));
 await client.submit(values,config,{fetcher});await client.submit(values,config,{fetcher});assert.equal(stored.size,1);assert.equal(stored.get('test@example.com').p_interest,'ceramic');
});
test('optional phone supports Egypt, Arabic digits, and international codes',()=>{
 assert.equal(client.normalizePhone(''),null);
 assert.equal(client.normalizePhone('010 1234 5678','+20'),'+201012345678');
 assert.equal(client.normalizePhone('٠١٠١٢٣٤٥٦٧٨','+20'),'+201012345678');
 assert.equal(client.normalizePhone('00966501234567'),'+966501234567');
 assert.equal(client.normalizePhone('0501234567','+966'),'+966501234567');
 assert.equal(client.normalizePhone('+447911123456','other'),'+447911123456');
 for(const phone of ['123','hello','+2012345','010123456789012','+00000000000'])assert.equal(client.normalizePhone(phone),false);
});
test('WhatsApp cannot be requested without a valid phone number',async()=>{
 await assert.rejects(client.submit({...values,whatsapp_opt_in:true},config),e=>e.code==='INVALID_PHONE');
 const handler=createHandler({env});assert.equal((await handler(request({...values,whatsapp_opt_in:true}))).status,400);
});
test('Mystery registration retains its own source, number and WhatsApp consent',async()=>{
 let stored;const handler=createHandler({env,fetcher:async(url,init)=>{stored=JSON.parse(init.body);return Response.json(true);}});
 await client.submit({...values,interest:'mystery',source:'mystery',phone:'+201012345678',whatsapp_opt_in:true},config,{fetcher:(url,init)=>handler(new Request(url,{...init,headers:{...init.headers,origin:'https://freehand.example'}}))});
 assert.equal(stored.p_interest,'mystery');assert.equal(stored.p_source,'mystery');assert.equal(stored.p_phone,'+201012345678');assert.equal(stored.p_whatsapp_opt_in,true);
});
test('edge rejects malformed phone and non-boolean WhatsApp consent',async()=>{
 const handler=createHandler({env});for(const extra of [{phone:'bad'},{phone:123},{phone:'+000000000'},{whatsapp_opt_in:'yes'}])assert.equal((await handler(request({...values,...extra}))).status,400);
});
