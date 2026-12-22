'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),B=require('../core.cjs');
const {run,wait}=require('../proof/b6.cjs'),P=require('../proof/b15.cjs');
const q=(s,type,extra={})=>B.preview(s,{type,...extra});
const work=s=>q(s,'houseWork');
const addForge={type:'deck',op:'build',kind:'forge',x:3,y:0,rot:1};
test('real fuel-reserve and manual controls keep the same costs; policy never launches',()=>{
 const r=P.main();
 assert.equal(r.normal.manual.afterToll.hour,24);assert.equal(r.normal.mixed.afterToll.hour,20);
 assert.equal(r.normal.manual.interventions,2);assert.equal(r.normal.mixed.interventions,1);
 assert.equal(r.normal.mixed.meeting.home,'ford');
 assert.equal(r.normal.mixed.meeting.fuel,7);assert.equal(r.normal.mixed.meeting.stock.food,6);
 assert.equal(r.normal.fuel.meeting.stock.food,0);assert(!r.normal.food.route.canMove);
 assert.equal(r.normal.mixed.bonus,6);assert.equal(r.normal.mixed.after.rations,11);
 assert.equal(r.trial.mixed.meeting.stock.food,3);assert.equal(r.trial.mixed.meeting.rights.used,2);
});
test('mass change recalculates the real target; two free batches do not produce extra food',()=>{
 let s=run(P.start({pledge:null}),P.reserve());
 assert.equal(work(s).reserve.fuel,6);
 s=run(s,addForge);assert.equal(work(s).reserve.fuel,8);
 s=wait(s,2);assert.equal(s.hour,16);assert.equal(s.home.fuel,7);
 assert.deepEqual(work(s).nextBatch,{id:'fuel',qty:5});
 s=wait(s,8);assert.equal(s.home.fuel,12);assert.equal(s.home.stock.food,0);
 assert.equal(s.h2.sites.ford.used,2);assert.equal(work(s).nextBatch,null);
 assert.equal(s.home.work.policy,'food');
});
test('suspended drawing, lost power, real departure and manual cancel do not mint or preserve a ghost order',()=>{
 let s=run(P.start(),P.reserve(),{type:'wardRun',operating:false});
 assert.equal(work(s).nextBatch,null);
 s=wait(s,4);assert.equal(s.home.fuel,2);assert.equal(s.home.work.reserveFuelTo,'mill');
 s=run(s,{type:'wardRun',operating:true},{type:'deck',op:'remove',kind:'still'});
 assert.equal(work(s).nextBatch,null);assert.equal(s.home.work.reserveFuelTo,'mill');
 s=run(s,P.reserve(null));assert.equal(s.home.work.reserveFuelTo,null);
 assert.throws(()=>run(s,P.reserve('bad-place')),{code:'HOME_RESERVE_TARGET'});
 s=run(s,P.reserve('mill'),{type:'houseRefuel'},{type:'moveHome',to:'mill',pause:true});
 assert.equal(s.home.work.reserveFuelTo,null);
 assert.throws(()=>run(s,P.reserve('home')),{code:'NOT_HOME'});
});
test('authentic archived v6 and v7 prior to the new field have no preselected reserve',()=>{
 const old=require('../proof/B11-archived-v6.json');
 assert.equal(B.importSave(JSON.stringify(old)).home.work.reserveFuelTo,null);
 const v=JSON.parse(B.exportSave(P.start()));delete v.state.home.work.reserveFuelTo;
 assert.equal(B.importSave(JSON.stringify(v)).home.work.reserveFuelTo,null);
 v.state.home.work.reserveFuelTo='??';
 assert.throws(()=>B.importSave(JSON.stringify(v)),{code:'SAVE_FORMAT'});
});
test('a real dry stop cannot produce fuel and an impossible weighted estimate preserves regular policy',()=>{
 let s=P.start();
 s=run(s,{type:'houseRefuel'},{type:'houseRefuel'},{type:'moveHome',to:'north',pause:true},{type:'travel',to:'north'});
 s=wait(s,14);assert.equal(s.home.place,'north');
 s=run(s,P.reserve('mill'));const old=s.home.fuel;
 s=wait(s,8);
 assert.equal(s.home.fuel,old);assert.equal(work(s).nextBatch,null);
 assert.equal(s.home.work.reserveFuelTo,'mill');
 const h=require('../home.cjs');
 // Probe a planning estimate outside the small region's public graph only.
 // The actual region is not patched and no game result uses this resolver.
 const over=P.start();
 const testRoute=(from,to)=>({hours:28,path:[from,to]});
 const planned=run(over,P.reserve());
 assert(h.reservation(planned,'mill',testRoute).overCapacity);
 assert.deepEqual(h.status(planned,testRoute).nextBatch,{id:'food',qty:3});
});
