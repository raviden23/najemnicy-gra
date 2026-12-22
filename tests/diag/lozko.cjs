'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs'),F=require(root+'/app/flow.cjs');
const {firstHome}=require('../road-cases.cjs'),{pilot}=require('../../campaign/proof/b17.cjs');
function test({origin='board',take=false,work=false,course=false,clinic=false,send=false}={}){
 let initial=origin==='board'?firstHome():pilot({mode:'mobile',stop:'meeting',stewardship:true,pledge:true});
 let g=F.open(initial), log=[];
 const s=()=>g.campaign,b=()=>g.battle;
 function act(type,p={}){
  log.push({h:s().hour,round:b()?.round,type,...p});
  g=F.transition(g,{type,...p});while(b()?.side==='enemy')g=F.transition(g,A.choose(b()));
 }
 const pick=(type,id,to)=>{
  const o=A.legal(b()).find(q=>q.type===type&&(!id||q.actor===id)&&(!to||[q.to,q.target,q.parcel].includes(to)));
  assert(o,[type,id,to,b()?.round].join(' '));
  const {type:t,...p}=o;act(t,p);
 };
 function wait(until){let n=0;while(until()){assert(++n<90);if(s().paused)act('waitHour');else act('tick',{hours:1});}}
 function route(type,key,id){act(type,{[key]:id});wait(()=>s().travel);}
 function snap(){
  const v=s(),j=B.preview(v,{type:'jobs'});
  return {h:v.hour,pos:v.place,home:v.home.place,route:v.home.travel,gold:v.gold,rations:v.rations,debt:v.arrears,
  stock:v.home.stock.food,fuel:v.home.fuel,right:v.h2.sites[v.home.place],crew:v.home.crew,civil:v.maryna==='joined',
  field:B.living(v).map(u=>[u.id,u.hp,u.injury,u.equipment.durability]), jobs:j.people.map(p=>[p.id,p.job,p.left]), events:j.log};
 }
 if(origin==='board'){
  // h16 full. To admit a civilian earlier, reclaim one wounded newcomer at
  // the same meeting; no occupant is automatically ejected.
  if(take)act('fieldJoin',{id:'lena'});
  if(take)act('joinMaryna');
  if(clinic)act('heal',{id:'lena'});
  if(work)act('wardPay');
  wait(()=>s().hour<32);
  for(const id of ['miran','dobek','lena'])if(s().home.crew.includes(id))act('fieldJoin',{id});
  act('sell',{itemId:'salvage'});const quote=B.preview(s(),{type:'repairSquad'});act('repairSquad',{cost:quote.cost});
 }else{
  if(take)act('joinMaryna');
  if(course)act('reserveFuel',{to:'mill'});
  act('swapHome',{stay:'lena'});
 }
 assert.equal(s().maryna==='joined',take);
 const departure=snap(),tollOrder=origin==='board'?[['dobek',0],['nera',1],['miran',3]]:[['olin',1],['miran',3]];
 for(const [id,slot] of tollOrder)act('place',{id,slot});
 route('accept','offerId','road-toll');act('begin');
 pick('move',origin==='board'?'dobek':'olin','D2');pick('guard',origin==='board'?'dobek':'olin');
 pick('move','miran','D6');pick('guard','miran');
 while(b()&&b().round<3)pick('guard');
 if(b())pick('retreat');
 const toll=snap(),tollResult=s().completed.at(-1);
 act('closeReport');
 route('travel','to',origin==='board'?'home':'ford');
 const before=snap();
 if(s().home.stock.food)act('houseCollect');
 if(s().home.crew.includes('lena'))act('fieldJoin',{id:'lena'});
 const s1=snap();
 let move=null;
 if(send&&origin==='bridge'){
  let plan=B.preview(s(),{type:'moveHome',to:'mill'});
  if(!plan.canMove){act('houseRefuel');plan=B.preview(s(),{type:'moveHome',to:'mill'});}
  if(plan.canMove){act('moveHome',{to:'mill',pause:true});move=plan;}
 }
 let q=B.preview(s(),{type:'accept',offerId:'sealed-recovery'});
 if(!q.reachable)act('buyRation',{qty:q.journey.rations-s().rations});
 if(origin==='board'&&s().roster.miran.equipment.durability<5)act('repair',{id:'miran'});
 if(origin==='board'){
  act('place',{id:'dobek',slot:0});act('place',{id:'nera',slot:1});
 }else{
  act('place',{id:'miran',slot:0});act('place',{id:'olin',slot:1});
 }
 route('accept','offerId','sealed-recovery');const timely=s().undertaking.early;act('begin');
 const a=origin==='board'?'dobek':'miran',z=origin==='board'?'nera':'olin';
 pick('move',a,'D3');pick('pickup',a,'seal');pick('move',z,'C3');pick('guard',z);
 while(b()&&b().round<2)pick('guard');pick('handoff',a,z);pick('move',z,'B4');pick('deliver',z);if(b())pick('retreat');
 const afterFight=snap(),entry=s().completed.at(-1),exported=B.exportSave(s());
 assert.deepEqual(B.importSave(exported),s());let meeting=null;
 if(move){
   act('closeReport');wait(()=>s().home.travel);
   assert(B.preview(s(),{type:'houseWork'}).meeting);
   meeting=snap();
 }
 return {origin,take,work,course,clinic,send,move,meeting,departure,toll,tollResult,before,s1,timely,end:afterFight,result:entry,save:exported,log};
}
module.exports={test};
if(require.main===module){
 const paths=[
   {origin:'board'},{origin:'board',take:true},
   {origin:'board',work:true},{origin:'board',take:true,work:true},
   {origin:'bridge',send:true},{origin:'bridge',course:true,send:true},
   {origin:'bridge',take:true,send:true},{origin:'bridge',take:true,course:true,send:true}
 ];
 for(const opts of paths){
   const trial=test(opts);
   if(process.argv.includes('--orders'))console.log(JSON.stringify(trial));
   else{
     const v=trial.meeting||trial.end;
     console.log(JSON.stringify({opts,who:v.field,toll:trial.tollResult.progress.done,seal:trial.result.progress.done,hour:v.h,gold:v.gold,food:v.rations,stock:v.stock,fuel:v.fuel}));
   }
 }
}

