import {test} from 'node:test';import assert from 'node:assert/strict';
import {sealDispatch,openDispatch,applyDispatch,parsePairingCode,pairingCode,cleanDispatch} from '../dist/dispatch.js';
const pair={id:'11111111-1111-4111-8111-111111111111',key:Buffer.alloc(32,5).toString('base64'),mode:'test',managerToken:'a'.repeat(64)},order={name:'Fictional Person',phone:'206-555-0100',address:'100 Test St, Seattle',ticket:'1',hasColdItems:false,hasAlcohol:false};
const payload={version:1,mode:'test',kind:'batch',orders:[order,{...order,ticket:'2'}]};
test('AES dispatch encrypts customer content and authenticates pair, mode and packet ID',async()=>{const p=await sealDispatch(pair,payload);assert.ok(!JSON.stringify(p).includes(order.name));assert.deepEqual((await openDispatch(pair,p)).orders.map(x=>x.ticket),['1','2']);await assert.rejects(()=>openDispatch({...pair,id:crypto.randomUUID()},p));await assert.rejects(()=>openDispatch(pair,{...p,id:crypto.randomUUID()}));await assert.rejects(()=>openDispatch({...pair,mode:'live'},p));});
test('pairing code retains scoped manager credentials and rejects malformed codes',()=>{const parsed=parsePairingCode(pairingCode(pair));assert.equal(parsed.token,pair.managerToken);assert.equal(parsed.key,pair.key);assert.throws(()=>parsePairingCode('bad'));});
test('each addition keeps one color, duplicates are idempotent, sequence resets per shift',()=>{const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};for(let i=0;i<5;i++){const id=crypto.randomUUID();const result=applyDispatch(state,{id},payload,'test');assert.equal(result.addition,i+1);const orders=state.deliveries.filter(d=>d.dispatchId===id);assert.equal(new Set(orders.map(d=>d.dispatchColor)).size,1);assert.equal(orders[0].dispatchColor,['orange','blue','purple','yellow','orange'][i]);assert.equal(new Set(orders.map(d=>d.batchId)).size,1);assert.ok(orders.every(d=>d.status==='pending'&&!d.readyAt&&!d.readySource));assert.equal(applyDispatch(state,{id},payload,'test').duplicate,true);}state.shifts[0].status='finalized';state.shifts.push({id:'s2',status:'active'});assert.equal(applyDispatch(state,{id:crypto.randomUUID()},payload,'test').color,'orange');assert.equal(state.deliveries.length,12);});
test('no shift waits; wrong mode rejects; dispatch cannot overwrite local orders',()=>{const state={shifts:[],deliveries:[]};assert.equal(applyDispatch(state,{id:crypto.randomUUID()},payload,'test').waiting,true);assert.equal(state.deliveries.length,0);assert.throws(()=>applyDispatch(state,{id:crypto.randomUUID()},payload,'live'));const p=cleanDispatch({...payload,orders:[{...order,id:'existing',status:'delivered',shiftId:'other'}]});assert.equal(p.orders[0].id,undefined);assert.equal(p.orders[0].status,undefined);assert.throws(()=>cleanDispatch({...payload,orders:[{...order,hasAlcohol:undefined}]}));});
test('receipt prevents reimport after the original shift is deleted',()=>{const state={shifts:[{id:'s',status:'active'}],deliveries:[]},packet={id:crypto.randomUUID()};applyDispatch(state,packet,payload,'test');state.shifts=[{id:'new',status:'active'}];state.deliveries=[];assert.equal(applyDispatch(state,packet,payload,'test').duplicate,true);assert.equal(state.deliveries.length,0);});
test('oversized addition fails before a manager outbox can be locked for retry',async()=>{await assert.rejects(()=>sealDispatch(pair,{...payload,orders:Array.from({length:12},()=>({...order,notes:'x'.repeat(2000),coldItemDetails:'x'.repeat(500)}))}),/too large/);});

import {dispatchSnapshot,sealDispatchView,openDispatchView} from '../dist/dispatch.js';
test('colors restart when all unfinished manager additions are gone, completed colors stay',()=>{const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};applyDispatch(state,{id:crypto.randomUUID()},payload,'test');for(const d of state.deliveries)d.status='delivered';const second=applyDispatch(state,{id:crypto.randomUUID()},payload,'test');assert.equal(second.color,'orange');assert.equal(state.deliveries[0].dispatchColor,'orange');assert.equal(applyDispatch(state,{id:crypto.randomUUID()},payload,'test').color,'blue');});
test('group requests combine existing single IDs without duplication and assign batch colors',()=>{const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]},single={...payload,kind:'single',orders:[order]};applyDispatch(state,{id:crypto.randomUUID()},single,'test');applyDispatch(state,{id:crypto.randomUUID()},single,'test');const ids=state.deliveries.map(d=>d.id),command={version:1,action:'group',mode:'test',deliveryIds:ids},packet={id:crypto.randomUUID()};const result=applyDispatch(state,packet,command,'test');assert.equal(result.grouped,2);assert.equal(result.color,'orange');assert.equal(state.deliveries.length,2);assert.equal(new Set(state.deliveries.map(d=>d.batchId)).size,1);assert.equal(new Set(state.deliveries.map(d=>d.dispatchGroupId)).size,1);assert.equal(applyDispatch(state,packet,command,'test').duplicate,true);for(let i=0;i<2;i++)applyDispatch(state,{id:crypto.randomUUID()},single,'test');assert.equal(applyDispatch(state,{id:crypto.randomUUID()},{...command,deliveryIds:state.deliveries.slice(2).map(d=>d.id)},'test').color,'blue');});
test('driver rejects regrouping underway, completed, or another pairing’s orders and records outcome',()=>{for(const change of [{status:'active',departedAt:new Date().toISOString()},{status:'delivered'},{batchId:'existing'}]){const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};applyDispatch(state,{id:crypto.randomUUID()},{...payload,kind:'single'},'test');Object.assign(state.deliveries[0],change);const p={id:crypto.randomUUID()},r=applyDispatch(state,p,{version:1,action:'group',mode:'test',deliveryIds:state.deliveries.map(d=>d.id)},'test');assert.ok(r.rejected);assert.equal(state.dispatchCommandResults[p.id].outcome,'rejected');assert.equal(state.deliveries[1].batchId,null);}const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};applyDispatch(state,{id:crypto.randomUUID()},{...payload,kind:'single'},'test');assert.ok(applyDispatch(state,{id:crypto.randomUUID(),allowedDispatchIds:[]},{version:1,action:'group',mode:'test',deliveryIds:state.deliveries.map(d=>d.id)},'test').rejected);});
test('shared status includes current driver-created orders but excludes private tips, reimbursement and customer directory',async()=>{const state={shifts:[{id:'s',status:'active',tips:{secret:'private'}}],deliveries:[],runs:[],settings:{rate:9},customers:[{name:'Hidden'}]},p={id:crypto.randomUUID()};applyDispatch(state,p,payload,'test');state.deliveries.push({...state.deliveries[0],id:'private',dispatchId:'other',name:'Hidden Name'});const view=dispatchSnapshot(state,[p.id]);assert.equal(view.orders.length,3);assert.equal(view.orders.find(d=>d.id==='private').readOnly,true);assert.equal(view.customers,undefined);assert.equal(view.orders[0].tipCents,undefined);assert.equal(view.settings,undefined);assert.equal(view.shifts,undefined);const sealed=await sealDispatchView(pair,view,100);assert.ok(!sealed.ciphertext.includes(order.name));assert.equal((await openDispatchView(pair,sealed)).orders.length,3);await assert.rejects(()=>openDispatchView({...pair,mode:'live'},sealed));});
import {reconcileDispatchColors} from '../dist/dispatch.js';
test('upgrade fixes unfinished colors after a finished addition without recoloring completed history',()=>{const state={shifts:[{id:'s',dispatchReceipts:[]}],deliveries:[{id:'old',shiftId:'s',dispatchId:'a',dispatchColor:'orange',enteredAt:'2026-11-21T02:00:00Z',completedAt:'2026-11-21T02:10:00Z',status:'delivered'},{id:'new1',shiftId:'s',dispatchId:'b',dispatchColor:'blue',enteredAt:'2026-11-21T02:15:00Z',status:'ready'},{id:'new2',shiftId:'s',dispatchId:'c',dispatchColor:'purple',enteredAt:'2026-11-21T02:16:00Z',status:'ready'}]};reconcileDispatchColors(state);assert.deepEqual(state.deliveries.map(d=>d.dispatchColor),['orange','orange','blue']);reconcileDispatchColors(state);assert.deepEqual(state.deliveries.map(d=>d.dispatchColor),['orange','orange','blue']);});
test('manager route updates keep orders, colors and readiness and change only full unstarted batch order',()=>{const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};applyDispatch(state,{id:crypto.randomUUID()},payload,'test');const before=state.deliveries.map(d=>({id:d.id,color:d.dispatchColor,status:d.status})),command={version:1,action:'reorder',mode:'test',batchId:state.deliveries[0].batchId,deliveryIds:state.deliveries.map(d=>d.id).reverse()};const result=applyDispatch(state,{id:crypto.randomUUID()},command,'test');assert.equal(result.reordered,2);assert.deepEqual(state.deliveries.map(d=>({id:d.id,color:d.dispatchColor,status:d.status})),before);assert.deepEqual([...state.deliveries].sort((a,b)=>a.batchPosition-b.batchPosition).map(d=>d.id),command.deliveryIds);assert.ok(state.deliveries.every(d=>d.routeCustomized&&d.routeOrderSource==='manager'));assert.ok(applyDispatch(state,{id:crypto.randomUUID()},{...command,deliveryIds:[command.deliveryIds[0]]},'test').rejected);state.deliveries[0].status='active';assert.ok(applyDispatch(state,{id:crypto.randomUUID()},command,'test').rejected);});
test('route commands round-trip authenticated encryption and cannot include duplicate order IDs',async()=>{const command={version:1,action:'reorder',mode:'test',batchId:'batch-test',deliveryIds:['a','b']},sealed=await sealDispatch(pair,command);assert.deepEqual(await openDispatch(pair,sealed),command);assert.throws(()=>cleanDispatch({...command,deliveryIds:['a','a']}));assert.throws(()=>cleanDispatch({...command,batchId:''}));});

import {pendingDriverReceipts,dispatchRunProgress} from '../dist/dispatch.js';
import {completeRuns,endRun} from '../dist/domain.js';
import {duplicateTicket} from '../dist/order-care.js';

test('transport import and driver confirmation are distinct and survive retry',()=>{
 const state={shifts:[{id:'s',status:'active'}],deliveries:[],runs:[]};
 const packet={id:'addition',pairId:pair.id};
 applyDispatch(state,packet,payload,'test');
 const waiting=pendingDriverReceipts(state,pair.id);
 assert.equal(waiting.length,2);
 assert.equal(pendingDriverReceipts(state,'another-pair').length,0);
 assert.ok(dispatchSnapshot(state,[packet.id]).orders.every(d=>d.awaitingDriverConfirmation));
 const at='2026-12-05T00:00:00.000Z';
 for(const d of waiting)d.driverConfirmedAt=at;
 assert.equal(applyDispatch(state,packet,payload,'test').duplicate,true);
 assert.equal(pendingDriverReceipts(state,pair.id).length,0);
 assert.ok(dispatchSnapshot(state,[packet.id]).orders.every(d=>d.driverConfirmedAt===at&&!d.awaitingDriverConfirmation));
});

test('Dispatch can mark a driver-created order ready in the current shift only',()=>{
 const local={id:'driver-order',shiftId:'s',status:'pending',enteredAt:'2026-12-05T00:00:00Z'};
 const state={shifts:[{id:'s',status:'active'}],deliveries:[local,{...local,id:'old',shiftId:'last-shift'}],runs:[]};
 const sendReady=id=>applyDispatch(state,{id:crypto.randomUUID(),pairId:pair.id,allowedDispatchIds:[]},{version:1,mode:'test',action:'ready',deliveryIds:[id]},'test','2026-12-05T00:01:00Z');
 assert.ok(sendReady('old').rejected);
 state.runs.push({shiftId:'s',status:'active',deliveryIds:[local.id]});
 assert.ok(sendReady(local.id).rejected);
 state.runs.length=0;
 assert.equal(sendReady(local.id).ready,1);
 assert.equal(local.status,'ready');
 assert.equal(local.readySource,'dispatch-manual');
});

test('run progress advances to returning automatically and clears on restaurant return',()=>{
 const shift={id:'s',status:'active'};
 const run={id:'r',shiftId:'s',startedAt:'2026-12-05T00:00:00Z',status:'active',deliveryIds:['one','two']};
 const state={shifts:[shift],runs:[run],deliveries:[
  {id:'one',shiftId:'s',status:'delivered',completedAt:'2026-12-05T00:10:00Z'},
  {id:'two',shiftId:'s',status:'active'}
 ]};
 assert.deepEqual(dispatchRunProgress(state,shift),{phase:'delivering',stop:2,total:2,estimatedReturnAt:null});
 state.deliveries[1].status='delivered';
 state.deliveries[1].completedAt='2026-12-05T00:20:00Z';
 completeRuns(state);
 for(const minutes of [6,8,10])state.runs.push({
  status:'returned',deliveryIds:['previous'],completedAt:'2026-12-04T00:00:00Z',
  returnedAt:new Date(Date.UTC(2026,11,4,0,minutes)).toISOString()
 });
 assert.equal(dispatchRunProgress(state,shift).phase,'returning');
 assert.equal(dispatchRunProgress(state,shift).estimatedReturnAt,'2026-12-05T00:28:00.000Z');
 endRun(state,'2026-12-05T00:29:00Z');
 assert.deepEqual(dispatchRunProgress(state,shift),{phase:'restaurant'});
});

test('duplicate ticket warning includes unsaved drafts and respects ignored records',()=>{
 assert.equal(duplicateTicket({ticket:'41'},[{ticket:'#0041'}]),true);
 assert.equal(duplicateTicket({id:'same',ticket:'41'},[{id:'same',ticket:'41'}]),false);
 assert.equal(duplicateTicket({ticket:'41'},[{ticket:'41',status:'canceled'}]),false);
 assert.equal(duplicateTicket({ticket:''},[{ticket:''}]),false);
});
