'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const a=require('./core.cjs'),f=require('./field.cjs');
const {nextBattle}=require('./a3.cjs');
const {play,ready}=require('./proof.cjs');
const {fullSalt,saltRuns,stamps,ocean,swaps,brine,fast,series}=require('./a4.cjs');
const returns=(b,actor)=>a.legal(b).find(x=>x.actor===actor&&x.type==='return'&&x.to==='B5');

test('Three recoveries: values belong to cargo, not to the character or to a cosmetic title',()=>{
 const standard=nextBattle(ready(),'first-recover');
 const controls=[
  [standard,'B3',[['ledger',1,'C4'],['seal',1,'E5']]],
  [nextBattle(ocean(),'salt-return'),'B5',[['barrel',2,'D5'],['flask',1,'C3']]],
  [stamps()[0].begin,'B4',[['seal',1,'D3'],['prints',1,'D6']]]
 ];
 const icons=new Map();
 for(const [state,gate,loads] of controls){
  const b=a.create(state.pending);
  assert.equal(f.mission(b).gates.player,gate);
  assert.deepEqual(b.parcels.map(p=>[p.id,p.mass,p.at]),loads);
  for(const p of b.parcels){assert(p.icon&&p.name);icons.set(p.id,p.icon);}
 }
 assert.equal(new Set(icons.values()).size,5);
});

test('Before pickup, before handoff and after both, forecasts match the effective mass',()=>{
 const b=play(a.create(nextBattle(ocean(),'salt-return').pending),brine.slice(0,1));
 const pickup=a.preview(b,brine[1]);
 assert.equal(pickup.cargoMass,2);assert.equal(pickup.mass,3);
 assert.equal(f.mass(b,a.unit(b,'olin')),1);
 const loaded=play(b,brine.slice(1));
 const hand={type:'handoff',actor:'olin',target:'lena'};
 assert.equal(a.preview(loaded,hand).mass,5);
 const next=a.dispatch(loaded,hand);
 assert.equal(f.mass(next,a.unit(next,'lena')),5);
 assert.equal(f.mass(next,a.unit(next,'olin')),1);
 assert.equal(next.parcels.filter(p=>p.carrier==='lena').length,1);
});

test('Clean threshold with the same Olin: 3/3 can return, 3/2 must not. Ordinary pass remains legal',()=>{
 const [plate,mail,pair,flask]=saltRuns();
 for(const x of [plate,mail,pair,flask]){
  assert.equal(x.end.progress.done,1);
  assert.equal(x.after.gold-x.begin.gold,11);
  assert.equal(x.after.completed.at(-1).progress.done,1);
  assert.equal(x.end.parcels.find(p=>p.delivered==='player').id,x===flask?'flask':'barrel');
  assert(!x.begin.pending.units.some(p=>p.skills.includes('relay')));
 }
 assert.deepEqual([plate,mail,pair].map(x=>[x.path.weight,x.path.capacity]),[[3,3],[3,2],[4,2]]);
 assert.deepEqual(returns(plate.r2,'olin'),fast[0]);
 for(const x of [mail,pair]){
  assert.equal(x.path.reason,'heavy');assert(!returns(x.r2,'olin'));
  assert.throws(()=>a.dispatch(x.r2,fast[0]),{code:'BATTLE_ORDER'});
 }
 assert.equal(plate.after.roster.olin.hp,7);assert.equal(pair.after.roster.olin.injury,'wound');
 const heavy=a.create(flask.begin.pending);
 assert(!f.routes(heavy,a.unit(heavy,'olin')).D5);
 assert(f.routes(heavy,a.unit(heavy,'olin')).C3);
});

test('Control: a light raider with the barrel faces the same capacity limit',()=>{
 for(const prep of [[],[swaps[0]]]){
  const b=play(a.create(nextBattle(ocean(),'salt-return',prep).pending),brine);
  const raider=a.unit(b,'foe:2'),olin=a.unit(b,'olin');
  assert.equal(f.mass(b,raider),1);
  // Isolate the actor: leave the terrain, trace, gear and AI routes intact.
  [raider.at,olin.at]=[olin.at,raider.at];b.side='enemy';b.parcels[0].carrier=raider.id;
  const cmd=returns(b,raider.id);
  assert.equal(f.mass(b,raider),3);
  assert.equal(Boolean(cmd),!prep.length);
  if(cmd)assert.equal(a.unit(a.dispatch(b,cmd),raider.id).at,'B5');
 }
});

test('Sealed recovery: distinct ways out, same legal base and deadline bonus',()=>{
 const [stamp,prints]=stamps();
 assert.deepEqual(stamp.begin.pending,prints.begin.pending);
 assert.deepEqual([stamp,prints].map(x=>x.end.parcels.find(p=>p.delivered==='player').id),['seal','prints']);
 assert.deepEqual([stamp,prints].map(x=>[x.after.gold,x.after.roster.miran.hp]),[[52,10],[52,5]]);
});

test('Southern ford: previously idle hunters no longer oscillate while the target is exposed',()=>{
 const [single,paired]=series(6);
 assert.equal(single.bouncers+paired.bouncers,0);
 assert.equal(single.unanswered,0);
});

test('Let the raiders approach with the heavy load; collect both without a lesson',()=>{
 const {begin,end,after}=fullSalt();
 assert.equal(begin.pending.battleSeed,794414060);assert.equal(after.gold,40);
 assert.equal(end.progress.done,2);assert.equal(end.round,5);
 assert.deepEqual(end.feed.filter(x=>x.type==='pickup'&&x.parcel==='barrel').map(x=>x.actor),['foe:0','foe:2','miran']);
 assert(!a.result(end).units.some(x=>x.dead||x.injury));
});
