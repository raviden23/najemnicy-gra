'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('./core.cjs'),F=require('./field.cjs'),body=require('./condition.cjs'),{fixture}=require('./example.cjs');
const order={type:'relieve',actor:'ira',target:'lena'};
function board(training=true){
 const b=A.create(fixture(392));
 const i=A.unit(b,'ira'),l=A.unit(b,'lena'),m=A.unit(b,'miran');
 Object.assign(i,{at:'D3',skills:training?['relieve']:[],effort:3,stress:2,misses:{target:'foe:0',weapon:'blade',count:1}});
 Object.assign(l,{at:'D2',ready:false,guarding:true,effort:1,stress:1,misses:null});
 Object.assign(m,{at:'C2',skills:['relieve'],ready:true,guarding:false});
 b.traces=[{id:'example:0',owner:'lena',start:'A3',end:'C3',capacity:2,expires:2}];
 return b;
}
test('Relieve uses the only activation, exchanges adjacent places, transfers only cover and advances the enemy',()=>{
 const b=board(),u=A.unit(b,'ira'),v=A.unit(b,'lena'),before=JSON.stringify(b);
 const p=A.preview(b,order);
 assert.deepEqual([p.from,p.to,p.targetFrom,p.targetTo,p.targetLosesGuard],['D3','D2','D2','D3',true]);
 assert.deepEqual(p.after,body.spend(u,'guard'));
 assert.equal(JSON.stringify(b),before);
 const after=A.dispatch(b,order),i=A.unit(after,'ira'),l=A.unit(after,'lena');
 assert.equal(after.side,'enemy');assert.equal(after.active,null);
 assert.equal(after.seed,b.seed);assert.deepEqual(after.traces,b.traces);
 assert.deepEqual([i.at,l.at,i.ready,l.ready,i.guarding,l.guarding],['D2','D3',false,false,true,false]);
 assert.deepEqual([i.effort,i.stress,i.misses],[p.after.effort,p.after.stress,null]);
 assert.deepEqual([l.effort,l.stress,l.misses],[v.effort,v.stress,v.misses]);
 assert.deepEqual(after.progress,b.progress);
 assert.deepEqual(after.feed.at(-1),{round:b.round,...order,from:'D3',to:'D2'});
 const state=A.dispatch(after,A.legal(after).find(c=>c.type==='guard'));
 assert(A.legal(state).some(c=>c.type==='relieve'&&c.actor==='miran'&&c.target==='ira'));
 assert(!A.legal(state).some(c=>c.type==='relieve'&&c.actor==='miran'&&c.target==='lena'));
});
test('Relieve requires the trained ready actor and living, spent, guarding, adjacent ally; nobody carries cargo',()=>{
 for(const mutate of [
   b=>{A.unit(b,'ira').skills=[];},
   b=>{A.unit(b,'ira').ready=false;},
   b=>{A.unit(b,'ira').hp=0;},
   b=>{A.unit(b,'lena').ready=true;},
   b=>{A.unit(b,'lena').guarding=false;},
   b=>{A.unit(b,'lena').hp=0;},
   b=>{A.unit(b,'lena').saved=true;},
   b=>{A.unit(b,'lena').at='D6';},
   b=>{A.unit(b,'lena').side='enemy';},
   b=>{b.active='miran';},
   ...['ira','lena'].map(carrier=>b=>{b.missionId='recover';b.terrainId='mill';b.parcels=[{id:'pack',mass:1,carrier,at:null,delivered:null}];}),
 ]){
  const b=board();mutate(b);
  assert(!A.legal(b).some(c=>c.type==='relieve'&&c.actor==='ira'&&c.target==='lena'));
  assert.throws(()=>A.dispatch(b,order),{code:'BATTLE_ORDER'});
  assert.throws(()=>A.preview(b,order),{code:'BATTLE_ORDER'});
 }
 assert(!A.legal(board(false)).some(c=>c.type==='relieve'&&c.actor==='ira'));
});
test('The relieved unit actually loses absorption: forecast for the defender no longer subtracts guard',()=>{
 const b=board();
 const foe=A.unit(b,'foe:0');foe.at='E3';
 const after=A.dispatch(b,order),hit={type:'attack',actor:'foe:0',target:'lena'};
 const exposed=A.preview(after,hit);
 const control=structuredClone(after);A.unit(control,'lena').guarding=true;
 const guarded=A.preview(control,hit);
 assert.equal(exposed.effects.full.stopped,0);assert.equal(guarded.effects.full.stopped,2);
 assert(exposed.effects.full.armor+exposed.effects.full.hp>guarded.effects.full.armor+guarded.effects.full.hp);
});
test('After an ordinary move, relieve can be chosen in place of the action; moving alone never exchanges units',()=>{
 const b=board(),i=A.unit(b,'ira'),l=A.unit(b,'lena');
 i.at='B3';l.at='D3';i.effort=0;
 const m=A.legal(b).find(c=>c.type==='move'&&c.actor==='ira'&&F.adjacent(c.to,l.at));
 assert(m);
 const after=A.dispatch(b,m);
 assert.equal(after.active,'ira');
 assert.equal(A.unit(after,'lena').at,'D3');
 assert.equal(A.unit(after,'ira').at,m.to);
 assert(A.legal(after).some(c=>c.type==='relieve'&&c.actor==='ira'&&c.target==='lena'));
});
