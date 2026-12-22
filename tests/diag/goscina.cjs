'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs'),F=require(root+'/app/flow.cjs');
const {init,orders:prefix}=require('./trzecia.cjs'),start={options:init};
function replay(invite,pay){
 let g=F.open(B.create(start.options)),log=[];
 for(const c of prefix)g=F.transition(g,c);
 const s=()=>g.campaign,b=()=>g.battle;
 function send(c){log.push(c);g=F.transition(g,c);while(b()?.side==='enemy'){const p=A.choose(b());log.push(p);g=F.transition(g,p);}}
 const go=(type,p={})=>send({type,...p}),at=h=>{while(s().hour<h){if(s().paused)go('waitHour');else go('tick',{hours:1});}};
 const snap=()=>({hour:s().hour,place:s().place,gold:s().gold,rations:s().rations,debt:s().arrears,stock:s().home.stock.food,wards:s().h2.sites.home,field:B.living(s()).map(p=>[p.id,p.hp,p.equipment.durability]),jobs:B.preview(s(),{type:'jobs'}),save:B.exportSave(s())});
 go('travel',{to:'home'});at(14);go('swapHome',{stay:'nera'});
 if(invite==='early')go('joinMaryna');go('swapHome',{stay:'lena'});at(30);
 go('fieldJoin',{id:'nera'});go('fieldJoin',{id:'lena'});go('swapHome',{stay:'miran'});at(38);
 go('fieldJoin',{id:'miran'});go('houseCollect');go('repairSquad',{cost:18});
 if(invite==='late')go('joinMaryna');if(pay)go('wardPay');
 go('accept',{offerId:'first-recover'});at(48);
 const entry=snap();
 if(invite==='early'&&pay)a.deepEqual([entry.gold,entry.rations,entry.field.map(u=>u.slice(1))],[5,5,[[10,8],[10,5],[10,5]]]);
 go('begin');
 // Same priority in each arm; choose only legal moves, aim for Lista,
 // rescue if possible, retire once delivered or at the round-six limit.
 const find=(type,id,to)=>A.legal(b()).find(c=>c.type===type&&(!id||c.actor===id)&&(!to||[c.target,c.to,c.parcel].includes(to)));
 let n=0;
 while(b()){
  a(++n<100);
  const parcel=b().parcels.find(p=>p.id==='ledger');
  if(parcel.delivered==='player'||b().round>=6){send(find('retreat'));break;}
  const who=parcel.carrier;
  const rescue=A.legal(b()).find(c=>c.type==='rescue');
  let c=rescue;
  if(!c&&who&&!who.startsWith('foe:'))c=find('deliver',who)||find('return',who,'B3')||find('disengage',who,'B3')||find('move',who,'B3')||find('handoff',who,'nera');
  if(!c&&!who)c=['miran','nera','lena'].map(id=>find('pickup',id,'ledger')||find('move',id,parcel.at)).find(Boolean);
  if(!c)c=find('attack','miran')||find('attack','nera')||find('guard');
  send(c);
 }
 const result=s().completed.at(-1),after=snap();
 go('closeReport');const way=B.preview(s(),{type:'travel',to:'home'});
 let bought=0;if(way.rations>s().rations&&s().gold>=(way.rations-s().rations)*B.market.roadRationPrice){bought=way.rations-s().rations;go('buyRation',{qty:bought});}
 let back=null,collected=null;
 if(s().rations>=way.rations){go('travel',{to:'home'});at(s().hour+s().travel.duration);back=snap();if(s().home.stock.food)go('houseCollect');collected=snap();}
 let maintenance=null;
 if(collected&&B.living(s()).some(u=>u.id==='nera')&&s().roster.nera.equipment.durability===0){go('repair',{id:'nera'});maintenance=snap();}
 return {invite,pay,entry,result,after,way,bought,back,collected,maintenance,log};
}
console.log(JSON.stringify([replay('early',true),replay('late',true),replay('none',true),replay('none',false)],null,2));
