'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),field=require('../battle/core.cjs'),scout=require('../campaign/scout.cjs');
const from=(k)=>B.importSave(fs.readFileSync(path.join(__dirname,'fixtures','oko',k+'.json'),'utf8'));
const sight=(key,id='first-recover')=>{
  const state=from(key), save=B.exportSave(state);
  const q=B.preview(state,{type:'accept',offerId:id});
  const text=scout.brief(q,state,B.living(state),s=>s);
  a.equal(B.exportSave(state),save);
  return {q,text,state,i:q.intelligence};
};
test('Droga: oddział może zdążyć, ale osada nie. Nie obiecuj kursu bez paliwa',()=>{
 const {state,q,text,i}=sight('d3');
 a.equal(state.hour,8);a.equal(q.journey.hours,4);a.equal(q.earlyUntil,16);a.equal(q.earnsEarly,true);
 const way=B.preview(state,{type:'moveHome',to:'mill'});
 a.equal(way.canMove,false);a.deepEqual(i.travelCost,{hours:way.hours,fuel:way.fuel,onHand:state.home.fuel});
 a.match(text,/20 godz., paliwo 14 \(masz 10\)/);a.match(text,/termin dopłaty \+7/);
 a.equal(i.observer,null);a.equal(i.formation.length,0);
 const route=sight('mlyn-czekamy-h16');a.equal(route.i.eta,20);
 a.equal(route.i.travelCost,null);a.match(route.text,/20.*przepadnie dopłata \+7/);
 a.equal(route.i.observer,null);
});
test('Ten sam Dobek: nazwany zwiadowca w zasięgu jednego odcinka, nie mag i nie usługa w tle',()=>{
 const ford=sight('dobek-w-polu','second-ford');
 a.equal(ford.i.observer,'dobek');a.match(ford.text,/Dobek · Bystre oko/);
 a.equal(sight('dobek-w-polu','sealed-recovery').i,undefined);
 const mill=sight('dobek-na-brzegu','sealed-recovery');a.equal(mill.i.observer,'dobek');
 const {state,i}=mill;
 a.throws(()=>B.dispatch(state,{type:'accept',offerId:'sealed-recovery'}),{code:'INSUFFICIENT_RATIONS'});
 // Knowing the destination doesn't supply it. Start at home, buy the real shortfall.
 let at=B.dispatch(ford.state,{type:'buyRation',qty:mill.q.journey.rations-state.rations});
 for(const cmd of [{type:'travel',to:'ford'},{type:'tick',hours:6}])at=B.dispatch(at,cmd);
 a.equal(at.hour,state.hour);
 a.deepEqual(B.preview(at,{type:'accept',offerId:'sealed-recovery'}).intelligence,i);
 at=B.dispatch(at,{type:'accept',offerId:'sealed-recovery'});
 a.equal(B.preview(at,{type:'accept',offerId:'sealed-recovery'}).intelligence,undefined);
 at=B.dispatch(at,{type:'tick',hours:4});
 a.equal(at.hour,75);a.equal(at.rations,0);
 const fieldInput=B.dispatch(at,{type:'begin'}).pending;
 a.deepEqual(i.formation,field.deployment(fieldInput));
 for(const who of i.formation)a.deepEqual(Object.keys(who).sort(),['armorId','at','name','weaponId']);
 a.equal(sight('dobek-w-osadzie','second-ford').i.observer,'dobek');
 for(const k of ['dobek-ranny']){
   const stay=sight(k,'second-ford');
   a(stay.state.roster.dobek.skills.includes('keen'));
   a.equal(stay.i,undefined);
 }
 const fixed=sight('dom-staly-aktualny','sealed-recovery');
 a.equal(fixed.state.home.mode,'fixed');a.equal(fixed.i,undefined);
});
test('Zwiadowca w izbie: nie trzeba chwilowej zamiany Runy z Dobkiem',()=>{
 const {state,q,text,i}=sight('trojka','second-ford');
 a.match(text,/Dobek w osadzie · Bystre oko/);
 a.equal(i.observer,'dobek');a.equal(i.formation.length,3);
 a(state.home.crew.includes('dobek'));a(!B.living(state).some(x=>x.id==='dobek'));
 const t=B.dispatch(state,{type:'swapHome',stay:'runa',join:'dobek'});
 const observed=B.preview(t,{type:'accept',offerId:q.id});
 a.deepEqual(i.formation,observed.intelligence.formation);
 const back=B.dispatch(t,{type:'swapHome',stay:'dobek',join:'runa'});
 const launch=s=>B.dispatch(s,{type:'accept',offerId:q.id});
 const before=launch(state),after=launch(back);
 a.equal(B.preview(before,{type:'accept',offerId:q.id}).intelligence,undefined);
 const arrive=s=>B.dispatch(s,{type:'tick',hours:s.travel.duration});
 const start=s=>B.dispatch(arrive(s),{type:'begin'}).pending;
 a.deepEqual(start(before),start(after));
 a.deepEqual(field.deployment(start(before)),i.formation);
});
test('Istniejący koszt: lekcja i kuracja blokują relację także przy bezczynności',()=>{
 for(const k of ['uczen','opieka','wolny-z-opieka']){
   const {state,i}=sight(k,'southern-ford');
   a.equal(state.roster.olin.injury,null);
   a(state.roster.olin.skills.includes('keen'));
   if(k==='uczen')a.equal(state.home.work.lesson.id,'olin');
   else a.equal(state.home.jobs.care.olin,1);
   a.equal(i,undefined);
 }
});
test('Pełny wóz nie wyłącza rozmowy. Nie wolno wysłać dziewiątej osoby',()=>{
 for(const k of ['pelno','pelno-wolny']){
   const {state,i}=sight(k,'southern-ford');
   a.equal(B.living(state).length,8);a.equal(i.observer,'olin');a.equal(i.formation.length,8);
   a.throws(()=>B.dispatch(state,{type:'fieldJoin',id:'olin'}),{code:'FULL_ROSTER'});
   const other={type:'accept',offerId:'late-toll'};
   a.equal(B.preview(state,other).intelligence.observer,'olin');
   const away=B.dispatch(state,{type:'travel',to:'mill'});
   a.equal(B.preview(away,other).intelligence,undefined);
   a.equal(B.preview(B.dispatch(away,{type:'tick',hours:4}),{type:'accept',offerId:'southern-ford'}).intelligence,undefined);
 }
});
