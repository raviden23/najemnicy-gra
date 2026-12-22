'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('./core.cjs');
const {fixture:sample,firstFord}=require('./example.cjs');
// These are original A1 expectations for the explicit legacy contract.
const fixture=(...args)=>({...sample(...args),classicFord:true});
const {chances,outcome}=require('./impact.cjs');
const {dist,routes,cells}=require('./field.cjs');
test('A1: real legal path, opponent and a paid group survive withdrawal',()=>{
  const input=fixture(), before=JSON.stringify(input);
  const {commands,result}=firstFord(input);
  assert.equal(result.outcome,'retreat');assert.deepEqual(result.progress,{done:1,total:3});
  assert.deepEqual(result.loot,[{itemId:'buckle',qty:1}]);
  assert(commands.find(c=>c.type==='attack'&&c.actor.startsWith('foe:')));
  assert.equal(result.units.length,input.units.length);
  assert.deepEqual(result.units.map(u=>u.id),input.units.map(u=>u.id));
  assert.equal(before,JSON.stringify(input));
  let b=core.create(input);
  for(const cmd of commands){
    const snapshot=JSON.stringify(b);core.preview(b,cmd);core.preview(b,cmd);core.legal(b);
    if(b.side==='enemy')assert.deepEqual(core.choose(b),cmd);
    const next=core.dispatch(b,cmd);
    assert.equal(JSON.stringify(b),snapshot);b=next;
  }
  assert.deepEqual(core.result(b),result);assert.deepEqual(core.legal(b),[]);
  assert.throws(()=>core.dispatch(b,{type:'retreat'}),{code:'BATTLE_ORDER'});
});
test('A1: rejects reused ID, wrong actor and injected bonus',()=>{
  let input=fixture(0),b=core.create(input);
  input.units[0].id=input.units[1].id;
  assert.throws(()=>core.create(input),{code:'BATTLE_SLOT'});
  assert.throws(()=>core.dispatch(b,{type:'guard',actor:'foe:0'}),{code:'BATTLE_ORDER'});
  assert.throws(()=>core.dispatch(b,{type:'guard',actor:'ira',reward:1}),{code:'BATTLE_ORDER'});
  b=core.dispatch(b,{type:'move',actor:'ira',to:'D3'});
  assert(core.legal(b).every(c=>c.actor==='ira'||c.type==='retreat'));
  assert.throws(()=>core.dispatch(b,{type:'move',actor:'ira',to:'E3'}),{code:'BATTLE_ORDER'});
});
test('A1: full / grazing / missed buckets and anti-streak limits match actual rolls',()=>{
  assert.deepEqual(chances(45,25,2),{full:45,graze:37,miss:18,bonus:12,eligible:true});
  assert.equal(chances(20,25,2).bonus,0);
  for(let f=0;f<=100;f+=5)for(let g=0;g<=100-f;g+=5)for(let n=0;n<4;n++){
    const c=chances(f,g,n);
    const bag={full:0,graze:0,miss:0};for(let roll=0;roll<100;roll++)bag[outcome(c,roll)]++;
    for(const k in bag)assert.equal(c[k],bag[k]);
  }
});
test('A1: valid AI orders finish a complete fight for every seed; no missing people',()=>{
  for(let seed=0;seed<12;seed++){
    let b=core.create(fixture(seed));
    while(!core.result(b)&&b.step<80)b=core.dispatch(b,core.choose(b));
    const r=core.result(b);assert(r);assert(r.rounds<=5);
    assert.equal(r.units.length,3);assert.equal(new Set(r.units.map(u=>u.id)).size,3);
    for(const u of r.units){assert.equal(u.dead,u.hp===0);assert(u.armorLeft>=0);}
  }
});
test('A1: guard preview, damage and downed ally recovery persist through the result',()=>{
  let b=core.create(fixture());
  const a=core.unit(b,'ira'),v=core.unit(b,'foe:0'),m=core.unit(b,'miran');
  v.at='C3';a.equipment.durability=0;a.hp=3;a.injury='wound';
  m.at='A3';
  const g=core.preview(b,{type:'guard',actor:'ira'});
  b=core.dispatch(b,{type:'guard',actor:'ira'});
  const c={type:'attack',actor:v.id,target:a.id};
  const p=core.preview(b,c);
  assert.equal(p.effects.full.stopped,g.stopped);
  const hurt=core.dispatch(b,c),event=hurt.feed.at(-1);
  assert.deepEqual(event.effect,p.effects[event.hit]);
  // Explicit rescue branch regardless of whether that particular roll dropped her.
  core.unit(hurt,'ira').hp=0;
  let rescued=core.dispatch(hurt,{type:'rescue',actor:'miran',target:'ira'});
  while(rescued.side==='enemy')rescued=core.dispatch(rescued,core.choose(rescued));
  rescued=core.dispatch(rescued,{type:'retreat'});
  const survivor=core.result(rescued).units.find(x=>x.id==='ira');
  assert.equal(survivor.hp,1);assert.equal(survivor.injury,'wound');assert.equal(survivor.dead,false);
});
