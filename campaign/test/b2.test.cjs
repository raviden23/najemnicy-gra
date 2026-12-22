'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../core.cjs'),A=require('../../battle/core.cjs');
const {firstFord,fork,playOpening,run,hire,accept,tick,begin,close}=require('../proof/b2.cjs');
const state=firstFord().state;
const raw=B.exportSave(state);
const originalPurchase=state.completed.at(-1).payout;

test('an actual ford creates two offers and three branches consuming their quoted time and upkeep',()=>{
  assert.equal(state.roster.ira.hp,3);
  assert.equal(state.roster.lena.look.face,3);
  assert.equal(originalPurchase,26);
  assert.equal(state.cargo.buckle,1);
  const preview=B.preview(state);
  assert.deepEqual(preview.offers.map(offer=>offer.id).slice(0,2),['first-recover','second-ford']);
  const direct=fork(raw,'direct'), wounded=B.preview(state).planning.injured;
  const healing=fork(raw,'healing'), lesson=fork(raw,'lesson');
  assert.equal(wounded[0].id,'ira');
  const hourCost=(c)=>[c.hour,c.gold,c.rations,c.roster.ira.hp,c.cargo.buckle,c.undertaking.early];
  assert.deepEqual(hourCost(direct),[12,34,10,3,1,true]);
  assert.deepEqual(hourCost(healing),[30,25,6,10,0,false]);
  assert.deepEqual(hourCost(lesson),[36,17,2,3,0,false]);
  assert.equal(preview.planning.train[0].gold,9);
  assert.equal(preview.planning.train[0].rations,12);
  assert.equal(preview.planning.train[0].lost,7);
  assert.equal(preview.planning.train[1].lost,13);
  assert.equal(new Set([direct.pending.battleSeed,healing.pending.battleSeed,lesson.pending.battleSeed]).size,1);
  assert.equal(new Set([direct.pending.battleId,healing.pending.battleId,lesson.pending.battleId]).size,3);
});

test('the learnt action buys a first-round delivery, not a free safe victory',()=>{
  const builds=['direct','healing','lesson','lessonSwap'].map(name=>playOpening(fork(raw,name),name));
  assert.equal(builds[0].namedLegal.some(x=>x.type==='relay'),false);
  assert.equal(builds[1].namedLegal.some(x=>x.type==='relay'),false);
  assert.equal(builds[2].namedLegal.some(x=>x.type==='relay'),true);
  assert.equal(builds[0].afterFirstAct.parcel.carrier,'ira');
  assert.equal(builds[2].afterFirstAct.parcel.carrier,'olin');
  assert.equal(builds[0].result.progress.done,0);
  assert.equal(builds[2].result.progress.done,1);
  assert.equal(builds[2].result.rounds,1);
  assert.ok(builds[2].result.units.find(x=>x.id==='ira').dead);
  assert.ok(!builds[3].result.units.find(x=>x.id==='ira').dead);
  assert.ok(builds[3].state.roster.ira.skills.includes('relay'));
  assert.equal(builds[3].state.roster.ira.hp,3);
  assert.equal(builds[3].state.roster.miran.equipment.durability,0);
  assert.equal(builds[3].state.gold,29);
});

test('immediate ford is better for the purse and unaltered wounded deployment misses its premium',()=>{
  const c=fork(raw,'fastFord');
  assert.equal(c.pending.units[0].id,'lena');
  const next=playOpening(c,'fastFord').state;
  assert.equal(next.gold,51);
  assert.equal(next.completed.at(-1).punctual,13);
  assert.equal(next.completed.at(-1).progress.done,1);
  assert.equal(next.roster.ira.hp,3);
  const poor=playOpening(fork(raw,'fastRisk'),'fastRisk').state;
  assert.equal(poor.completed.at(-1).punctual,0);
  assert.equal(poor.roster.ira.dead,true);
  assert.ok(B.preview(next).offers.some(o=>o.id==='first-recover'));
});

test('lose the buckle, keep a real path; lesson and sale cannot spend the buckle twice',()=>{
  const post=B.importSave(raw);
  let home=run(post,close,{type:'travel',to:'home'},tick(6));
  const sold=run(home,{type:'sell',itemId:'buckle'});
  assert.throws(()=>run(sold,{type:'train',id:'ira'}),{code:'NO_BUCKLE'});
  assert.ok(B.preview(sold).offers.some(x=>x.id==='first-recover'));
  const trained=run(home,{type:'train',id:'ira'});
  assert.throws(()=>run(trained,{type:'sell',itemId:'buckle'}),{code:'NOT_IN_STOCK'});
  assert.throws(()=>run(trained,{type:'train',id:'ira'}),{code:'ALREADY_LEARNED'});
  assert.deepEqual(B.importSave(B.exportSave(trained)).roster.ira.skills,['relay']);
  assert.equal(trained.dispositions.lessons[0],'ira');
  const noBuckle=run(B.create({settlement:'legacy',name:'Próba B2',seed:246013}),hire('ira'),hire('olin'),accept('first-ford'),tick(6),begin);
  const b=A.dispatch(A.create(noBuckle.pending),{type:'retreat'});
  const failed=run(noBuckle,{type:'settle',result:A.result(b)});
  assert.equal(failed.cargo.buckle,0);
  assert.ok(B.preview(failed).offers.length>=2);
  assert.equal(B.preview(failed).planning.canTrain,false);
});

test('buy/repair/transfer preserve durability rules, trade requires home, placement swaps stable IDs',()=>{
  let c=run(B.importSave(raw),close,{type:'travel',to:'home'},tick(6));
  assert.equal(c.roster.ira.equipment.durability,0);
  let other=run(c,{type:'swap',kind:'armor',id:'ira',other:'miran'});
  assert.equal(other.roster.ira.equipment.durability,5);
  assert.equal(other.roster.miran.equipment.durability,0);
  let repaired=run(c,{type:'repair',id:'ira'});
  assert.equal(repaired.gold,c.gold-5);
  assert.equal(repaired.roster.ira.equipment.durability,5);
  const price=B.preview(c,{type:'trade',id:'ira',kind:'armor',gearId:'coat'});
  assert.equal(price.cost,4);
  c=run(c,{type:'trade',id:'ira',kind:'armor',gearId:'coat'},{type:'buyRation'});
  assert.equal(c.roster.ira.equipment.armorId,'coat');
  assert.equal(c.roster.ira.equipment.durability,2);
  assert.equal(c.gold,29);
  c=run(c,{type:'place',id:'ira',slot:3});
  assert.equal(c.roster.ira.startSlot,3);
  assert.equal(c.roster.miran.startSlot,0);
  c=run(c,accept('first-recover'),tick(10));
  assert.throws(()=>run(c,{type:'trade',id:'ira',kind:'armor',gearId:'mail'}),{code:'NOT_HERE'});
});

test('internal B1 saves migrate, future versions and forged dispositions fail',()=>{
  const firstVersion=JSON.parse(raw);
  firstVersion.version=1;
  firstVersion.data=1;
  firstVersion.state.format=1;
  delete firstVersion.state.quay; delete firstVersion.state.fordFromBattle; delete firstVersion.state.fordGroupsFromBattle; delete firstVersion.state.maryna;
  firstVersion.state.roster.lena.look.face=1;
  firstVersion.state.recruits=[];
  delete firstVersion.state.dispositions;
  delete firstVersion.state.trials;
  delete firstVersion.state.rescue;
  const migrated=B.importSave(JSON.stringify(firstVersion));
  assert.deepEqual(migrated,{...state,quay:{from:state.completed.length+1,boat:null}});
  const tamper=JSON.parse(raw);
  tamper.state.roster.ira.skills.push('relay');
  assert.throws(()=>B.importSave(JSON.stringify(tamper)),{code:'SAVE_FORMAT'});
  tamper.version=777;
  assert.throws(()=>B.importSave(JSON.stringify(tamper)),{code:'SAVE_VERSION'});
});

test('near-empty rations after a longer actual mill fight can be topped up on the road',()=>{
  const c=fork(raw,'lessonSwap');
  let battle=playOpening(c,'lessonSwap',false).battle;
  while(!A.result(battle)&&battle.round<5&&battle.step<200){
    const legal=A.legal(battle);
    const order=battle.side==='enemy'?A.choose(battle):
      legal.find(x=>x.type==='attack'&&x.actor==='olin'&&x.target==='foe:1')||
      legal.find(x=>x.type==='move'&&x.actor==='olin'&&x.to==='C1')||
      legal.find(x=>x.type==='move'&&x.actor==='lena'&&x.to==='C3')||
      legal.find(x=>x.type==='attack')||legal.find(x=>x.type==='guard');
    battle=A.dispatch(battle,order);
  }
  if(!A.result(battle))battle=A.dispatch(battle,{type:'retreat'});
  const next=run(c,{type:'settle',result:A.result(battle)});
  assert.equal(next.hour,38);
  assert.equal(next.rations,2);
  const go={type:'travel',to:'home'};
  // B3 exposes the shorter route home via Brody Dolne; the old invalid
  // return at hour 48 is now possible one hour earlier. At the next feeding
  // boundary we still verify the exact road purchase, using normal time.
  let later=next;
  for(let i=0;i<12&&B.preview(later,go).rations<=later.rations;i++){later=run(later,{type:'pause',paused:false},tick(1),{type:'pause',paused:true});}
  const short=B.preview(later,go).rations-later.rations;
  assert.ok(short>0);
  assert.throws(()=>run(later,go),{code:'INSUFFICIENT_RATIONS'});
  const fed=run(later,{type:'buyRation',qty:short});
  assert.equal(fed.gold,later.gold-2*short);
  assert.equal(run(fed,go,tick(10)).place,'home');
});

test('a light courier can be prepared instead of hiring the expensive one',()=>{
  let c=run(B.create({settlement:'legacy',name:'Próba B2',seed:246013}),hire('ira'),accept('first-ford'),tick(6),begin);
  let fight=A.dispatch(A.create(c.pending),{type:'move',actor:'ira',to:'D3'});
  while(!A.result(fight)&&fight.step<200)
    fight=A.dispatch(fight,fight.side==='enemy'?A.choose(fight):A.legal(fight).find(x=>x.type==='guard'));
  c=run(c,{type:'settle',result:A.result(fight)});
  assert.equal(c.completed.at(-1).progress.done,3);
  assert.equal(c.gold,50);
  c=run(c,close,{type:'travel',to:'home'},tick(6),{type:'train',id:'ira'},
    {type:'trade',kind:'armor',id:'miran',gearId:'coat'},{type:'place',id:'miran',slot:1},
    {type:'repair',id:'ira'},accept('first-recover'),tick(10),begin);
  assert.deepEqual([c.hour,c.gold,c.rations],[36,31,5]);
  let b=A.create(c.pending);
  const issue=x=>{b=A.dispatch(b,x);}, ai=()=>{while(!A.result(b)&&b.side==='enemy')issue(A.choose(b));};
  issue({type:'move',actor:'ira',to:'C4'});
  issue({type:'relay',actor:'ira',target:'miran',parcel:'ledger'});ai();
  issue({type:'return',actor:'miran',trace:'trace:1',to:'B3'});
  issue({type:'deliver',actor:'miran'});ai();
  issue({type:'retreat'});
  const accomplished=run(c,{type:'settle',result:A.result(b)});
  assert.equal(accomplished.completed.at(-1).progress.done,1);
  assert.equal(accomplished.roster.ira.hp,3);
  assert.equal(accomplished.gold,43);
  assert.equal(accomplished.rations,5);
});
