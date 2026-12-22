'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const field=require('../battle/field.cjs'),A=require('../battle/core.cjs');
const {fixture}=require('../battle/example.cjs'),defs=require('../campaign/data/contracts.json');
const {campaignGoal,campaignProgress,campaignEnding}=require('../app/briefing.cjs');
test('p: nazwy i objaśnienia obecnych przykładów',()=>{
const {weapons}=require('../battle/data/gear.json');
const lang=require('../campaign/pl.json'),orig=require('../campaign/data/origins.json');
assert.match(weapons.bow.name,/^Łuk.*dwóch do czterech pól/);
assert.match(weapons.spear.name,/^Włócznia.*dwóch pól/);
assert.match(orig.ferrymen.name,/pochodzenie/);
assert.doesNotMatch(weapons.blade.name,/przewoźnika/);
assert.match(lang.trialGood.resolve,/nie traci punktu hartu/);
assert.doesNotMatch(JSON.stringify(lang),/ujęcie pomaga/i);
const stringValues=x=>typeof x==='string'?[x]:x&&typeof x==='object'?Object.values(x).flatMap(stringValues):[];
for(const data of [lang,require('../battle/pl.json'),require('../shared/skills.json')]){
 for(const value of stringValues(data))assert.doesNotMatch(value,/stres/i);
}
});
test('q/r: sześć typów, otwarcie i limit, legalne zwycięstwo i porażka',()=>{
for(const id of ['first-ford','southern-ford','classic','first-recover','road-toll','relief-1']){
const j=defs.find(x=>x.id===id)||{id,missionId:id==='classic'?'ford':'relief',terrainId:id==='classic'?'crossing':'road',enemyId:'raiders'};
const b=A.create({...fixture(),offerId:id,missionId:j.missionId,terrainId:j.terrainId,enemyId:j.enemyId,classicFord:id==='classic'});
assert(campaignGoal(b));assert(campaignProgress(b).includes('Trwa 1.'));
for(const win of [true,false]){
 const z=structuredClone(b), [u,...rest]=z.units.filter(x=>x.side==='player'), foes=z.units.filter(x=>x.side==='enemy');z.round=field.mission(z).limit;
 assert(campaignProgress(z).includes('Trwa '+z.round+'.'));
 for(const x of z.units)x.ready=x===u;
 if(win){
   if(z.parcels.length){const one=z.parcels[0];for(const k of z.parcels.slice(1)){k.delivered='player';k.at=null;k.carrier=null;z.progress.done++}
   one.at=null;one.carrier=u.id;u.at=field.mission(z).gates.player;}
   else if(z.convoy){z.convoy.families=[{no:1,at:'E3',done:false},{no:2,at:'F2',done:true},{no:3,at:'F4',done:true}];z.progress.done=2;u.at='F3';for(const [i,x] of foes.entries())x.at=['I1','I2','I3'][i];}
   else{const [p,q]=field.objectives(z);u.at=p;if(q)rest[0].at=q;if(z.missionId==='ford')z.progress.done=2;}
 }
 const c=A.legal(z).find(c=>c.type===(win&&z.parcels.length?'deliver':'guard')&&c.actor===u.id);
 const t=A.dispatch(z,c);assert.equal(t.outcome,win?'win':'loss',id);const ep=campaignEnding(t);assert.equal(ep.length,2);
 assert.match(ep[0],win?/dotarły|utrzymał|utrzymali|oddały/:/zmrok|Minął czas/i);
 console.log(id, t.outcome,t.progress.done+'/'+t.progress.total,ep[0]);
}
}
});

test('r: pozostałe punkty końca, z rzeczywistym legalnym rozkazem',()=>{
 function make(id){
  const j=defs.find(x=>x.id===id);
  return A.create({...fixture(),offerId:id,missionId:j.missionId,terrainId:j.terrainId,enemyId:j.enemyId});
 }
 const troop=(b,side)=>b.units.filter(x=>x.side===side);
 function end(b,side='player',type='guard'){
  b.side=side;
  const u=troop(b,side).find(x=>x.hp>0);
  for(const x of b.units)x.ready=x===u;
  const cmd=A.legal(b).find(c=>c.type===type&&(c.actor===u.id||type==='retreat'));
  assert(cmd,type);
  const x=A.dispatch(b,cmd);assert(x.outcome);
  return campaignEnding(x)[0];
 }
 const defeated=make('first-ford');for(const u of troop(defeated,'player'))u.hp=0;
 assert.match(end(defeated,'enemy'),/żadnej stojącej/);
 for(const [id,reason] of [['first-recover',/pakunki, których rabusie nie wywieźli/],['road-toll',/pokonaniu wszystkich przeciwników/],['first-ford',/rodziny ruszyły dalej same/]]){
  const b=make(id);for(const u of troop(b,'enemy'))u.hp=0;
  assert.match(end(b),reason,id);
 }
 assert.match(end(make('first-ford'),'player','retreat'),/się wycofała/);
});
