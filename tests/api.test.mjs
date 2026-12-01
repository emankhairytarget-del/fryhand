import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import waitlist from '../api/waitlist.mjs';
function response(){return {statusCode:200,headers:{},body:null,setHeader(k,v){this.headers[k.toLowerCase()]=v;},end(value){this.body=value;}};}
function request({method='POST',origin='https://freehandstore.com',body='{}',headers={}}={}){return Object.assign(Readable.from([]),{method,headers:{origin,'content-type':'application/json',...headers},body});}
test('Vercel adapter rejects unsupported methods and never caches contacts',async()=>{
 const res=response();await waitlist(request({method:'GET'}),res);assert.equal(res.statusCode,405);assert.equal(res.headers['cache-control'],'no-store');
});
test('Vercel adapter rejects an unapproved origin',async()=>{
 const res=response();await waitlist(request({origin:'https://unrelated.example'}),res);assert.equal(res.statusCode,403);
});
test('Vercel adapter handles the lazy JSON getter throwing',async()=>{
 const req=request();Object.defineProperty(req,'body',{get(){throw new Error('invalid JSON');}});const res=response();await waitlist(req,res);assert.equal(res.statusCode,400);
});
test('Vercel adapter bounds body size',async()=>{
 const res=response();await waitlist(request({body:'a'.repeat(4097)}),res);assert.equal(res.statusCode,413);
});
test('Vercel adapter preflights only an exact approved origin',async()=>{
 const res=response();await waitlist(request({method:'OPTIONS'}),res);assert.equal(res.statusCode,204);assert.equal(res.headers['access-control-allow-origin'],'https://freehandstore.com');
});
test('Vercel adapter handles parsed and streamed malformed requests',async()=>{
 for(const req of [request({body:{email:'wrong'}}),Object.assign(Readable.from(['bad json']),{method:'POST',headers:{origin:'https://freehandstore.com','content-type':'application/json'}})]){
  const res=response();await waitlist(req,res);assert.equal(res.statusCode,400);
 }
});
