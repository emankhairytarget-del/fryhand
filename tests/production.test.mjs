import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
test('production build refuses to publish an unconfigured registration form',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));const env={...process.env};for(const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','WAITLIST_RATE_SALT','WAITLIST_ENDPOINT'])delete env[key];
 const result=spawnSync(process.execPath,['scripts/build.mjs','--production'],{cwd:root,env,encoding:'utf8'});assert.equal(result.status,1);assert.match(result.stderr,/Production registration is not configured/);
});
test('deployment serves the static build and contains no anonymous database access',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));assert.equal(config.outputDirectory,'dist');assert.equal(config.buildCommand,'npm run verify');assert.equal(config.redirects[0].destination,'https://freehandstore.com/:path*');
 const client=readFileSync(new URL('../site/waitlist-client.js',import.meta.url),'utf8');assert(!client.includes('SUPABASE_SERVICE_ROLE_KEY'));assert(!client.includes('/rest/v1/'));
});
