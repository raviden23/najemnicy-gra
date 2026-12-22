'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../core.cjs'), R=require('../proof/b3.cjs');

test('having enough for one ration still needs aid when no ordinary job or route home is affordable',()=>{
  // Boundary fixture on top of a genuine resolved ford and toll; only time
  // and purse are set to the edge, not a synthetic battle outcome.
  const c={...R.itinerary().toll.state,hour:23,rations:0,gold:2,cargo:{buckle:0,salvage:0}};
  const available=B.preview(c).offers;
  assert.ok(available.filter(o=>!o.rescue).every(o=>o.journey.rations===4));
  assert.equal(B.preview(c,{type:'travel',to:'home'}).rations,4);
  assert.ok(available.some(o=>o.id==='relief-1'));
  assert.ok(!B.preview({...c,gold:8}).offers.some(o=>o.rescue));
  const job=R.go(c,'relief-1');
  assert.equal(job.hour,23);
  const helped=R.shortRelief(job,true).state;
  assert.ok(B.preview(helped).offers.some(o=>!o.rescue&&o.reachable));
  assert.equal(B.preview(helped).offers.some(o=>o.rescue),false);
});

test('sale of an earned buckle at home can fund the cheaper last rations and avoid aid',()=>{
  const c={...R.itinerary().ford.state,place:'home',hour:23,rations:0,gold:0};
  assert.ok(c.cargo.buckle>0);
  assert.ok(B.preview(c).offers.every(o=>!o.rescue));
  const ready=R.issue(c,{type:'sell',itemId:'buckle'},{type:'buyRation',qty:4});
  assert.equal(ready.gold,6);
  assert.ok(B.preview(ready).offers.some(o=>o.reachable));
});

test('all eight distinct contracts can run in succession and the final state offers no artificial aid',()=>{
 let c=R.issue(R.fresh(246013),R.hire('ira'));
 for(let i=0;i<8;i++){
   const job=B.preview(c).offers.find(o=>!o.rescue);
   assert.ok(job);
   if(!job.reachable)c=R.issue(c,{type:'buyRation',qty:job.journey.rations-c.rations});
   const fight=R.makeFight(R.go(c,job.id));fight.cmd({type:'retreat'});
   c=R.resume(fight.finish().state);
 }
 assert.equal(new Set(c.completed.map(e=>e.offerId)).size,8);
 assert.deepEqual(B.preview(c).offers,[]);
 assert.equal(B.preview({...c,rations:0,gold:0}).recovery,false);
});

test('an actual wiped crew with money remaining can still take local relief',()=>{
 const after=R.actualCollapse().state;
 assert.equal(after.gold,24);
 assert.equal(B.living(after).length,0);
 assert.equal(after.place,'south');
 assert.ok(B.preview(after).offers.some(o=>o.id==='relief-1'));
 assert.equal(R.go(R.resume(after),'relief-1').pending.units.length,3);
});

test('equipment changes the real barrel route while preserving an on-foot fallback',()=>{
 const p=require('../proof/b4.cjs').compareLoads();
 assert.ok(p.heavyLight.returns.some(x=>x.to==='B5'));
 assert.ok(!p.doubleMedium.returns.some(x=>x.to==='B5'));
 for(const t of [p.heavyLight,p.doubleMedium])assert.deepEqual([t.state.gold,t.result.progress.done],[25,1]);
 assert.equal(p.heavyLight.state.roster.olin.hp,7);
 assert.equal(p.doubleMedium.state.roster.olin.hp,4);
 assert.equal(p.doubleMedium.state.roster.olin.injury,'wound');
});
