'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const a=require('./core.cjs'),f=require('./field.cjs');
const {forecast}=require('./impact.cjs'),body=require('./condition.cjs');
const {fixture}=require('./example.cjs');
const {percent}=require('../shared/rules.cjs');
const jobs=require('../campaign/data/contracts.json');
const loan=require('../campaign/rescue.cjs');
const rules=require('./data/rules.json');
function field(job,amount=3){
  const base=fixture(0);
  const slots=[0,2,3,1,4,5,6,7];
  const units=job.missionId==='relief'?loan.crew('relief-1'):slots.slice(0,amount).map((slot,i)=>({
    ...base.units[i%3],id:'trial:'+i,name:'T'+i,startSlot:slot
  }));
  return a.create({...base,offerId:job.id,missionId:job.missionId,terrainId:job.terrainId,enemyId:job.enemyId,units});
}
function round(b){
  const before=b.round;
  while(!b.outcome&&b.round===before)b=a.dispatch(b,a.legal(b).find(x=>x.type==='guard'));
  return b;
}
test('A3: full-sized openings and every offered encounter are coherent until settlement',()=>{
 const scenarios=[...jobs,{id:'relief-1',missionId:'relief',terrainId:'road',enemyId:'raiders',total:1}];
 for(const job of scenarios){
  let b=field(job,8);
  assert.equal(b.progress.total,job.total);
  assert.equal(b.units.length,job.missionId==='relief'?5:16);
  for(const goal of [...f.objectives(b),...b.parcels.map(p=>p.at)])assert(!f.terrain(b).blocked.includes(goal));
  for(const u of f.standing(b,'enemy'))assert.equal(!!u.look.beast,job.enemyId==='swarm');
  const max=2*b.units.length*f.mission(b).limit;
  while(!b.outcome){
    assert(b.step<max);
    const active=f.standing(b),cells=active.map(u=>u.at);
    assert.equal(new Set(cells).size,cells.length);
    assert(cells.every(c=>f.cells.includes(c)&&!f.terrain(b).blocked.includes(c)));
    const cmd=a.choose(b),state=JSON.stringify(b);
    a.preview(b,cmd);assert.equal(JSON.stringify(b),state);
    b=a.dispatch(b,cmd);
    for(const u of b.units)assert(u.effort>=0&&u.stress>=0&&u.stress<=rules.body.stressLimit);
    for(const p of b.parcels)assert.equal([p.at,p.carrier,p.delivered].filter(Boolean).length,1);
  }
  const r=a.result(b);
  assert(r.progress.done<=r.progress.total);
  if(job.missionId==='relief')assert.deepEqual(r.loot,[]);
 }
});
test('A3: visiting different posts in different rounds is not simultaneous control',()=>{
 let b=field(jobs.find(x=>x.missionId==='toll'));
 b.units[0].at='D2';b=round(b);
 assert.equal(b.progress.done,0);
 b=round(b);assert.equal(b.progress.done,1);
 b.units[0].at='D6';b=round(b);assert.equal(b.progress.done,1);
 const partial=a.result(a.dispatch(b,{type:'retreat'}));
 assert.deepEqual(partial.progress,{done:1,total:2});assert.deepEqual(partial.loot,[]);
 b.units[1].at='D2';b=round(b);
 assert.equal(b.outcome,'win');assert.deepEqual(a.result(b).loot,[{itemId:'salvage',qty:1}]);
});
test('A3: the short task is winnable on either turn, not on R1, and gives no loot',()=>{
 const job={id:'relief-1',missionId:'relief',terrainId:'road',enemyId:'raiders'};
 for(const when of [2,3]){
  let b=field(job);b.units[0].at='C4';b=round(b);assert.equal(b.outcome,null);
  if(when===3){b.units[0].at='B3';b=round(b);b.units[0].at='C4';}
  b=round(b);assert.equal(b.outcome,'win');assert.equal(b.round,when);assert.deepEqual(a.result(b).loot,[]);
 }
});
test('A3: a wound and exertion change plans, while guarding restores both resources',()=>{
 const data=fixture(0),ira=data.units.find(u=>u.id==='ira');
 ira.hp=3;ira.injury='wound';ira.stats.resolve=4;
 let b=a.create(data);
 const u=a.unit(b,'ira');assert.equal(body.status(u).morale,1);
 assert(f.routes(b,u).D3);
 u.effort=body.threshold(u);assert.equal(f.routes(b,u).D3,undefined);
 assert(f.routes(b,u).C3);
 const cmd={type:'guard',actor:'ira'},p=a.preview(b,cmd);b=a.dispatch(b,cmd);
 assert.equal(a.unit(b,'ira').stress,p.after.stress);assert.equal(a.unit(b,'ira').effort,p.after.effort);
 assert.equal(a.unit(b,'ira').stress,0);
 assert.equal(a.unit(b,'ira').injury,'wound');
});
test('A3: final hit, morale loss and protection for witnesses use the same forecast as the preview',()=>{
 for(const [resolve,skill,loss] of [[6,[],1],[7,[],0],[6,['steady'],0]]){
  const b=a.create(fixture(0)),v=a.unit(b,'ira'),u=a.unit(b,'foe:0'),w=a.unit(b,'miran');
  b.side='enemy';u.at='C3';v.hp=1;v.equipment.durability=0;w.at='A3';w.stats.resolve=resolve;w.skills=skill;
  const cmd={type:'attack',actor:u.id,target:v.id},p=a.preview(b,cmd),before=forecast(w,u,b);
  assert(percent(b.seed).value<p.odds.full);assert.equal(p.effects.full.shaken.includes(w.id),!!loss);
  const next=a.dispatch(b,cmd),hit=next.feed.at(-1);
  assert.deepEqual(hit.effect,p.effects.full);
  const after=a.unit(next,w.id);assert.equal(after.stress,loss);
  assert.equal(before.odds.full-forecast(after,u,next).odds.full,rules.body.stressStep*loss);
 }
});
test('A3: keen is capped, lungs and endurance reduce different costs; protection is target-specific',()=>{
 const b=a.create(fixture(0)),u=a.unit(b,'miran'),v=a.unit(b,'foe:0');
 u.stats.endurance=6;u.stats.skill=6;const p=forecast(u,v,b);
 u.skills=['keen','lungs'];u.stats.endurance=7;const skilled=forecast(u,v,b);
 assert.equal(skilled.odds.full-p.odds.full,6);assert.equal(p.after.effort-skilled.after.effort,1);
 assert.equal(body.threshold(u),5);
 u.misses={count:2,target:v.id,weapon:u.equipment.weaponId};
 assert.equal(forecast(u,v,b).odds.bonus,12);assert.equal(forecast(u,a.unit(b,'foe:1'),b).odds.bonus,0);
 u.stats.skill=10;v.stats.alert=1;
 assert.equal(forecast(u,v,b).odds.full,70);assert.equal(forecast(u,v,b).mod.limit,70);
 u.stats.skill=1;v.stats.alert=10;
 assert.equal(forecast(u,v,b).odds.bonus,0);
});
test('A3: the controller never reads the random stream to choose its action',()=>{
 const b=field(jobs.find(x=>x.enemyId==='swarm'));b.side='enemy';
 const cmd=a.choose(b);
 b.seed=4294967295;assert.deepEqual(a.choose(b),cmd);
});
