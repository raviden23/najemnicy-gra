'use strict';
// Invariants, NOT the old AI path, are regression-tested against current rules.
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./example.cjs');
const a=require('./core.cjs'),f=require('./field.cjs');
function start(trained=true){
  const input=fixture(2864413022);
  Object.assign(input,{missionId:'recover',terrainId:'mill',offerId:'first-recover'});
  const ira=input.units.find(x=>x.id==='ira');
  ira.skills=trained?['relay']:[];
  input.units.push({...ira,id:'olin',name:'Olin',startSlot:1,skills:[],equipment:{weaponId:'bow',armorId:'coat',durability:2}});
  return a.create(input);
}
const enter={type:'move',actor:'ira',to:'C4'};
const relay={type:'relay',actor:'ira',target:'olin',parcel:'ledger'};
const back={type:'return',actor:'olin',trace:'trace:1',to:'B3'};
const leave={type:'deliver',actor:'olin'};
function cargo(b){
  for(const p of b.parcels)assert.equal([p.at,p.carrier,p.delivered].filter(Boolean).length,1);
  const loaded=b.parcels.map(p=>p.carrier).filter(Boolean);
  assert.equal(new Set(loaded).size,loaded.length);
  assert.equal(b.progress.done,b.parcels.filter(p=>p.delivered==='player').length);
}
function ready(){
  const b=a.dispatch(a.dispatch(start(),enter),relay);
  assert.equal(b.side,'enemy');
  assert(a.unit(b,'olin').ready);
  assert.throws(()=>a.dispatch(b,back),{code:'BATTLE_ORDER'});
  return a.dispatch(b,{type:'guard',actor:'foe:1'});
}
test('Wolna ręka needs the trained sender, never grants a chain, never preempts an enemy',()=>{
  const untrained=a.dispatch(start(false),enter);
  assert.throws(()=>a.dispatch(untrained,relay),{code:'BATTLE_ORDER'});
  const picked=a.dispatch(untrained,{type:'pickup',actor:'ira',parcel:'ledger'});
  assert.equal(picked.parcels[0].carrier,'ira');assert(!a.unit(picked,'ira').ready);
  const b=ready();cargo(b);
  assert.equal(f.mass(b,a.unit(b,'olin')),2);
  assert(a.legal(b).some(x=>x.actor==='olin'&&x.type==='disengage'&&x.to==='B3'));
  assert(!a.legal(b).some(x=>x.actor==='olin'&&x.type==='handoff'));
  const returned=a.dispatch(b,back);
  cargo(returned);assert.equal(returned.active,'olin');assert.equal(returned.traces.length,0);
  const given=a.dispatch(returned,leave);cargo(given);assert.equal(given.progress.done,1);
  assert(!a.legal(given).some(x=>x.actor==='olin'&&x.type==='deliver'));
});
test('Occupied, heavy, ordinary step: three separate reasons not to rely on a trace',()=>{
  const blocked=ready();a.unit(blocked,'miran').at='B3';
  assert.equal(f.readyPaths(blocked,a.unit(blocked,'olin'))[0].reason,'blocked');
  assert.throws(()=>a.dispatch(blocked,back),{code:'BATTLE_ORDER'});
  const loaded=ready();a.unit(loaded,'olin').equipment.armorId='mail';
  assert.equal(f.readyPaths(loaded,a.unit(loaded,'olin'))[0].reason,'heavy');
  assert.throws(()=>a.dispatch(loaded,back),{code:'BATTLE_ORDER'});
  const ordinary=ready();
  a.unit(ordinary,'foe:0').at='I7'; // control: no adjacent opponent
  const go=a.dispatch(ordinary,{type:'move',actor:'olin',to:'B3'});
  assert.equal(a.dispatch(go,leave).progress.done,1);
  assert(go.traces.some(t=>t.id===back.trace));
});
test('One round to use a trace; one real pickup/drop slot on defeat',()=>{
  let b=ready();
  const guard=()=>b=a.dispatch(b,a.legal(b).find(x=>x.type==='guard'));
  while(b.round<2)guard();
  assert(b.traces.some(x=>x.id===back.trace));
  while(b.round<3)guard();
  assert(!b.traces.some(x=>x.id===back.trace));
  const down=ready();
  const o=a.unit(down,'olin');o.hp=1;o.equipment.durability=0;
  const x=a.dispatch(down,{type:'guard',actor:'lena'});
  const y=a.dispatch(x,{type:'attack',actor:'foe:0',target:'olin'});
  cargo(y);assert.equal(y.parcels[0].at,'B4');assert.equal(y.parcels[0].carrier,null);
});
test('Either player or raider can cross a trace; a stolen return does not write another trace',()=>{
  const b=a.dispatch(a.dispatch(start(),enter),relay);
  // Control: a light raider already holds a package and wants to escape.
  const foe=a.unit(b,'foe:2');foe.at='D4';
  b.parcels[1].at=null;b.parcels[1].carrier=foe.id;
  const c=a.legal(b).find(cmd=>cmd.type==='return'&&cmd.actor===foe.id);
  assert(c);
  const after=a.dispatch(b,c);cargo(after);assert.equal(after.traces.length,0);
  assert.equal(a.unit(after,foe.id).at,'B3');
  assert.equal(after.active,foe.id);
});
