import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import worker from '../src/index.js';import {processDispatch} from '../src/dispatch.js';
const owner='a'.repeat(64),driver='b'.repeat(64),manager='c'.repeat(64),origin='https://tonykevinjr.github.io';
const digest=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
async function env(){const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));sql.prepare('INSERT INTO scanner_devices VALUES(?,?)').run(await digest(owner),Date.now());const DB={prepare(q){let args=[];const a={bind(...v){args=v;return a;},async first(){return sql.prepare(q).get(...args)||null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}};return a;}};return {sql,DB,ALLOWED_ORIGINS:origin};}
const request=(path,body,token)=>new Request('https://service.test/dispatch/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
async function connected(){const e=await env();const id=crypto.randomUUID();assert.equal((await worker.fetch(request('create',{id,mode:'test',driverToken:driver,managerToken:manager},owner),e)).status,200);return e;}
const packet=()=>({id:crypto.randomUUID(),mode:'test',iv:Buffer.alloc(12).toString('base64'),ciphertext:Buffer.alloc(32,8).toString('base64')});
test('pairing requires enrolled owner, roles are separated, mode mismatch rejects',async()=>{const e=await connected();assert.equal((await worker.fetch(request('create',{id:crypto.randomUUID(),mode:'test',driverToken:driver,managerToken:manager},'d'.repeat(64)),e)).status,401);assert.equal((await worker.fetch(request('send',packet(),driver),e)).status,403);assert.equal((await worker.fetch(request('inbox',{},manager),e)).status,403);assert.equal((await worker.fetch(request('send',{...packet(),mode:'live'},manager),e)).status,400);});
test('retry sends are idempotent and acknowledgment removes encrypted content',async()=>{const e=await connected(),p=packet();await worker.fetch(request('send',p,manager),e);await worker.fetch(request('send',p,manager),e);assert.equal(e.sql.prepare('SELECT count(*) AS n FROM dispatch_packets').get().n,1);assert.equal((await (await worker.fetch(request('inbox',{},driver),e)).json()).packets.length,1);await worker.fetch(request('ack',{id:p.id},driver),e);assert.equal(e.sql.prepare('SELECT ciphertext FROM dispatch_packets').get().ciphertext,null);assert.equal((await (await worker.fetch(request('status',{},manager),e)).json()).packets[0].status,'received');assert.equal((await (await worker.fetch(request('inbox',{},driver),e)).json()).packets.length,0);});
test('expired content is purged and manager cannot cancel or disconnect driver',async()=>{const e=await connected(),p=packet();await worker.fetch(request('send',p,manager),e);assert.equal((await worker.fetch(request('disconnect',{},manager),e)).status,403);await processDispatch(e,Date.now()+86400001,()=>{throw Error('Expired push');});assert.equal(e.sql.prepare('SELECT ciphertext FROM dispatch_packets').get().ciphertext,null);await worker.fetch(request('disconnect',{},driver),e);assert.equal((await worker.fetch(request('send',packet(),manager),e)).status,401);});
test('dispatch push contains only a generic signal and retries without touching shift reminders',async()=>{const e=await connected(),h=await digest(driver);e.sql.prepare('INSERT INTO devices(id,token_hash,subscription,updated_at) VALUES(?,?,?,?)').run('push',h,'{}',Date.now());await worker.fetch(request('push',{pushToken:driver},driver),e);await worker.fetch(request('send',packet(),manager),e);const sent=[];await processDispatch(e,Date.now()+100,async row=>{sent.push(row);return 201;});assert.equal(sent.length,1);assert.equal(sent[0].dispatch,true);assert.equal(sent[0].mode,'test');assert.equal(sent[0].ciphertext,undefined);await processDispatch(e,Date.now()+200,async()=>{throw Error('Duplicate push');});assert.equal(e.sql.prepare('SELECT due_at FROM devices').get().due_at,null);});
test('encrypted driver views are role-scoped, reject stale revisions and expire',async()=>{const e=await connected(),p=packet();const body={...p,revision:100};assert.equal((await worker.fetch(request('view',body,driver),e)).status,200);await worker.fetch(request('view',{...body,revision:99,ciphertext:Buffer.alloc(32,9).toString('base64')},driver),e);const data=await (await worker.fetch(request('view',{},manager),e)).json();assert.equal(data.view.revision,100);assert.equal(data.view.ciphertext,body.ciphertext);assert.equal((await worker.fetch(request('view',{},'d'.repeat(64)),e)).status,401);await processDispatch(e,Date.now()+86400001,async()=>201);assert.equal(e.sql.prepare('SELECT count(*) AS n FROM dispatch_views').get().n,0);});
test('ready lock-screen alerts survive driver acknowledgment and work on a run or without availability',async()=>{
 const e=await connected(),h=await digest(driver);
 e.sql.prepare('INSERT INTO devices(id,token_hash,subscription,updated_at) VALUES(?,?,?,?)').run('push',h,'{}',Date.now());
 await worker.fetch(request('push',{pushToken:driver},driver),e);
 const sent=[];
 const send=async row=>{sent.push(row);return 201;};
 const first={...packet(),notice:'ready'};
 await worker.fetch(request('send',first,manager),e);
 await worker.fetch(request('ack',{id:first.id},driver),e);
 assert.ok(e.sql.prepare('SELECT push_due FROM dispatch_packets WHERE id=?').get(first.id).push_due);
 await processDispatch(e,Date.now()+100,send);
 assert.equal(sent[0].notice,'ready');
 await worker.fetch(request('view',{...packet(),revision:Date.now(),available:false},driver),e);
 const second={...packet(),notice:'ready'};
 await worker.fetch(request('send',second,manager),e);
 await processDispatch(e,Date.now()+200,send);
 assert.deepEqual(sent.map(row=>row.id),[first.id,second.id]);
 await processDispatch(e,Date.now()+300,send);
 assert.equal(sent.length,2);
});
