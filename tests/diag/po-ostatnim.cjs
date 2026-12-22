'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const d=path.resolve(__dirname,'../..');
const B=require(d+'/campaign/core.cjs'),A=require(d+'/battle/core.cjs'),F=require(d+'/app/flow.cjs');
const {save:h42,orders:prep}=require('./ostatni-krok.cjs').run();
let stem=F.recover(h42);
for(const c of prep)stem=F.transition(stem,c);
a.deepEqual([stem.campaign.hour,stem.campaign.gold,stem.campaign.rations],[45,12,8]);
const stemLog=[];
function tick(g,log){const c={type:g.campaign.paused?'waitHour':'tick',hours:1};log.push(c);return F.transition(g,c);}
const home={type:'travel',to:'home'};stemLog.push(home);stem=F.transition(stem,home);
while(stem.campaign.travel)stem=tick(stem,stemLog);
a.deepEqual([stem.campaign.hour,stem.campaign.gold,stem.campaign.rations],[55,4,4]);
function run(kind){
 let g=F.recover(B.exportSave(stem.campaign)),log=[];
 const s=()=>g.campaign,b=()=>g.battle;
 function apply(c){log.push(c);g=F.transition(g,c);while(b()?.side==='enemy'){const e=A.choose(b());log.push(e);g=F.transition(g,e);}}
 const go=(type,p={})=>apply({type,...p});
 const wait=fn=>{let i=0;while(fn()){a(++i<60);g=tick(g,log);}};
 const snap=()=>({h:s().hour,place:s().place,gold:s().gold,rations:s().rations,debt:s().arrears,cargo:s().cargo,
  stock:s().home.stock.food,field:B.living(s()).map(u=>[u.id,u.hp,u.injury,u.equipment.durability,u.skills]),
  crew:s().home.crew.map(id=>[id,s().roster[id].hp,s().roster[id].injury,s().roster[id].skills]),save:B.exportSave(s())});
 const start=snap();
 go('swapHome',{stay:'dobek',join:'lena'});
 const sell=kind==='clasp'?'buckle':'salvage';a(s().cargo[sell]>0);go('sell',{itemId:sell});
 for(const id of kind==='clasp'?['nera','miran']:['nera'])go('repair',{id});
 if(s().home.stock.food)go('houseCollect');
 go('place',{id:'nera',slot:0});go('place',{id:'miran',slot:3});
 const offerId='road-toll';
 const price=B.preview(s(),{type:'accept',offerId}).journey.rations;
 if(price>s().rations)go('buyRation',{qty:price-s().rations});
 const until=snap();go('accept',{offerId});wait(()=>!!s().travel);
 const entry=snap();go('begin');
 function pick(type,id,to){return A.legal(b()).find(x=>x.type===type&&(!id||x.actor===id)&&(!to||x.to===to));}
 let n=0;while(b()){
  a(++n<90);
  const x=b();const c=pick('rescue')||
    (A.unit(x,'nera').at!=='D2'&&pick('move','nera','D2'))||
    (A.unit(x,'miran').at!=='D6'&&pick('move','miran','D6'))||pick('guard');
  apply(c);
 }
 const battle=s().completed.at(-1),report=snap();go('closeReport');
 const cost=B.preview(s(),{type:'travel',to:'home'}).rations-s().rations;
 let bought=0;if(cost>0&&s().gold>=cost*B.market.roadRationPrice){bought=cost;go('buyRation',{qty:cost});}
 a(s().rations>=B.preview(s(),{type:'travel',to:'home'}).rations);
 go('travel',{to:'home'});wait(()=>!!s().travel);
 if(s().home.stock.food)go('houseCollect');
 const reunion=snap();
 const quote=B.preview(s(),{type:'yardTrain',id:'dobek',skill:'relay'});
 let lesson=null;
 let lessonRationCost=0;
 if(!quote.reason){
  // Next meal covers two field mercenaries plus Dobek in reserve.
  const need=B.preview(s()).mealSize-s().rations;
  if(need>0&&s().gold>=quote.gold+need){go('buyRation',{qty:need});lessonRationCost=need;}
  go('yardTrain',{id:'dobek',skill:'relay'});
  wait(()=>!!s().home.work.lesson);lesson=snap();
 }
 return {kind,start,until,entry,battle,report,bought,reunion,quote,lesson,lessonRationCost,log};
}
const results=['clasp','keep'].map(run);
console.log(JSON.stringify({initial:B.exportSave(stem.campaign),stemLog,results},null,2));

