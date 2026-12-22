'use strict';
const assert=require('node:assert/strict');
const B=require('../core.cjs'),A=require('../../battle/core.cjs');
const H={...B,phases:s=>({place:s.place,partyETA:s.travel?s.travel.duration-s.travel.elapsed:0,
 homePlace:s.home.place,homeETA:s.home.travel?s.home.travel.duration-s.home.travel.elapsed:0,
 field:B.living(s).map(x=>x.id),reserve:s.home.crew[0]??null,fuel:s.home.fuel})};
const p=require('./b2.cjs');
const B3=require('./b3.cjs');
const run=(state,...moves)=>moves.reduce(H.dispatch,state);
const pause=x=>({type:'pause',paused:x});
const tick=hours=>({type:'tick',hours});
const travel=to=>({type:'travel',to}), home=to=>({type:'moveHome',to});
const close={type:'closeReport'}, hire=id=>({type:'hire',id}), offer=offerId=>({type:'accept',offerId}), begin={type:'begin'};
const legacy=B.exportSave(p.firstFord().state);
const from=(mode)=>({...H.importSave(legacy),home:H.create({settlement:'legacy',name:'porównanie',seed:246013,homeMode:mode}).home});
function finish(state){
 let b=A.create(state.pending);
 // As a proof of settlement, return from the real battle immediately; this
 // is not presented as progress in the recovery objective.
 b=A.dispatch(b,{type:'retreat'});
 const result=A.result(b);
 const end=run(state,{type:'settle',result});
 return {received:result.units.map(u=>u.id),outcome:result.outcome,end,options:B.preview(end).offers.map(x=>x.id)};
}
const routeMove=(s,id)=>{let n=run(s,offer(id)); if(n.travel)n=run(n,tick(n.travel.duration));return run(n,begin);};
function walk(s,to){
 let n=run(s,travel(to));
 while(n.travel){if(n.paused)n=run(n,pause(false));n=run(n,tick(24));}
 return n;
}
function twoPoint(s){
 const queued=run(s,offer('road-toll'));
 let n=queued;
 while(n.travel){if(n.paused)n=run(n,pause(false));n=run(n,tick(24));}
 n=run(n,begin);
 const t=B3.makeFight(n);
 const go=(type,actor,to)=>{t.act(o=>o.type===type&&o.actor===actor&&(!to||o.to===to));t.ai();};
 go('move','olin','D2');go('guard','olin');go('move','miran','D6');go('guard','miran');t.untilEnd();
 const result=t.done();
 return {state:run(n,{type:'settle',result}),result};
}
function mill(s){
 s=run(s,{type:'place',id:'miran',slot:0});
 const b=routeMove(s,'first-recover'), t=B3.makeFight(b);
 const go=(type,actor,to)=>{t.act(o=>o.type===type&&o.actor===actor&&(!to||o.to===to||o.target===to||o.parcel===to));t.ai();};
 go('move','miran','C4');go('pickup','miran','ledger');
 for(const id of ['olin','lena','dobek'])go('guard',id);
 go('handoff','miran','olin');go('return','olin','B3');go('deliver','olin');
 t.cmd({type:'retreat'});const result=t.done();
 return {state:run(b,{type:'settle',result}),result,units:b.pending.units.map(u=>u.id)};
}
function productive(mode,inspect=false){
 let s=run(from(mode),close);
 if(mode==='mobile')s=run(s,home('mill'));
 const paid=twoPoint(s);s=run(paid.state,close);
 if(mode==='fixed'){
   s=walk(s,'home');if(inspect)s=run(s,{type:'trial',id:'dobek'});s=run(s,hire('dobek'),{type:'swapHome',stay:'ira'});s=walk(s,'mill');
 } else {
   s=walk(s,'mill');
   if(s.home.travel)s=run(s,pause(false),tick(s.home.travel.duration-s.home.travel.elapsed));
   if(inspect)s=run(s,{type:'trial',id:'dobek'});
   const before=s.gold;
   s=run(s,hire('dobek'),{type:'swapHome',stay:'ira'});
   assert.equal(before-s.gold,11);
 }
 assert.equal(paid.result.progress.done,2);
 if(inspect){
  const q=B.preview(s,offer('sealed-recovery'));
  s=run(s,{type:'place',id:'miran',slot:0});
  const next=routeMove(s,'sealed-recovery'), t=B3.makeFight(next);
  const go=(type,actor,target)=>{
    t.act(o=>o.type===type&&o.actor===actor&&(!target||o.to===target||o.target===target||o.parcel===target));t.ai();
  };
  go('move','miran','D3');go('pickup','miran','seal');
  go('move','olin','C3');go('guard','olin');
  go('guard','lena');go('guard','dobek');
  go('handoff','miran','olin');go('move','olin','B4');go('deliver','olin');
  if(!t.done())t.cmd({type:'retreat'});const r=t.done(),out=run(next,{type:'settle',result:r});
  return {timeAtMill:s.hour,bonus:q.earlyBonus,qualified:q.earnsEarly,deadline:q.earlyUntil,gold:s.gold,
    fuel:s.home.fuel,stat:s.trials.dobek,result:r.progress,actualBonus:out.completed.at(-1).punctual,settledGold:out.gold,
    commands:t.current.history};
 }
 assert.equal(s.roster.ira.hp,3);
 const x=mill(s);
 return {toll:paid.result.progress,timeAtMill:s.hour,atMillGold:s.gold,atMillRations:s.rations,
   boarded:s.home.crew[0],fuel:s.home.fuel,fort:x.units,recovered:x.result.progress,
   finalGold:x.state.gold,finalRations:x.state.rations,next:B.preview(x.state).offers.map(o=>o.id)};
}
function sample(){
 const fixed=from('fixed'), mobile=from('mobile');
 const f=run(fixed,close,travel('home'),tick(6),hire('dobek'),{type:'swapHome',stay:'ira'},routePlaceholder());
 const m=run(mobile,close,home('ford'),tick(12),hire('dobek'),{type:'swapHome',stay:'ira'},routePlaceholder());
 const stopped=run(mobile,close);
 assert.equal(f.roster.ira.hp,3);assert.equal(m.roster.ira.hp,3);
 const row=(s,b)=>{
   const r=finish(b);
   return {start:b.hour,goldBefore:b.gold,rationsBefore:b.rations,home:s.home.place,fuel:s.home.fuel,
    field:r.received,ira:r.end.roster.ira.hp,cargo:r.end.cargo,terminal:r.outcome,next:r.options};
 };
 const q=(s)=>row(s,routeMove(s,'first-recover'));
 const concurrent=run(mobile,close,home('mill'),offer('road-toll'),tick(2));
 assert.equal(concurrent.travel.elapsed,2);assert.equal(concurrent.home.travel.elapsed,2);
 const reopen=H.importSave(H.exportSave(concurrent));assert.equal(reopen.paused,true);
 assert.deepEqual(H.phases(concurrent),H.phases(reopen));
 assert.equal(run(reopen,tick(3)).hour,reopen.hour);
 const resumed=run(reopen,pause(false),tick(24));
 assert.equal(resumed.place,'north');assert.equal(resumed.paused,true);
 assert.equal(resumed.home.travel.elapsed,7);assert.equal(resumed.home.fuel,0);
 return {deadlineWithTrialFixed:productive('fixed',true),deadlineWithTrialMobile:productive('mobile',true),productiveFixed:productive('fixed'),productiveMobile:productive('mobile'),fixedReturn:q(f),mobileMeet:q(m),mobileNoMove:q(stopped),
   simultaneous:H.phases(concurrent),resumed:H.phases(resumed)};
}
// Explicit no-op which checks no clock cost for swapping at the station.
function routePlaceholder(){return {type:'pause',paused:true};}
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path'),x=sample();
 if(process.argv.includes('--write')){
   fs.writeFileSync(path.join(__dirname,'B5-results.json'),JSON.stringify(x,null,2));
   fs.writeFileSync(path.join(__dirname,'B5-start.json'),B.exportSave(from('mobile')));
 }else console.log(JSON.stringify(x,null,2));
}
module.exports={sample};
