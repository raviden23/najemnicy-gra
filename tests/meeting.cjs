'use strict';
// Two honest continuations, with an additional control: make the same stop
// without taking anyone off the roster. Never manufacture an opponent or injury.
const assert=require('node:assert/strict');
const {route}=require('./after-first.cjs');
const A=require('../battle/core.cjs'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs');
function meeting(plan){
 const prior=route({late:false,mode:'rescue'});
 let game=F.recover(prior.save);
 const stages=[];
 const state=()=>game.campaign,field=()=>game.battle;
 function note(label){
  const c=state();
  stages.push({label,hour:c.hour,gold:c.gold,rations:c.rations,fuel:c.home.fuel,food:c.home.stock.food,
   team:B.living(c).map(u=>[u.id,u.hp,u.equipment.armorId,u.equipment.durability,u.injury]),
   house:c.home.crew.map(id=>[id,c.roster[id].hp,c.home.jobs.care[id]||0]),
   offer:c.completed.at(-1).offerId,progress:c.completed.at(-1).progress,
   battle:field()?{id:field().offerId,terrain:field().terrainId,roster:field().units.map(u=>[u.id,u.at])}:null});
  if(!field())assert.deepEqual(F.recover(B.exportSave(c)),game);
 }
 const orders=[];
 function act(q){
  if(field()?.side==='enemy')assert.deepEqual(A.choose(field()),q);
  orders.push(q);game=F.transition(game,q);
 }
 function moveTime(){
  let n=0;
  while(state().travel){
   if(state().paused)act({type:'pause',paused:false});
   act({type:'tick',hours:24});
   assert(++n<10);
  }
 }
 function pick(type,actor,to){
  const q=A.legal(field()).find(q=>q.type===type&&(!actor||q.actor===actor)&&(!to||q.to===to));
  assert(q);act(q);
  while(field()?.side==='enemy')act(A.choose(field()));
 }
 note('before');
 if(plan!=='stay')act({type:'moveHome',to:'ford',pause:true});
 for(const q of prior.orders){
  if(q.type==='tick'||q.type==='pause')continue;
  if(q.type==='begin')moveTime();
  act(q);
 }
 note('mill');
 act({type:'closeReport'});
 if(plan!=='stay'){
  act({type:'travel',to:'ford'});moveTime();
  assert.equal(state().place,state().home.place);note('meeting');
  if(plan==='care')act({type:'swapHome',stay:'miran',join:null});
 }
 act({type:'swap',kind:'armor',id:'lena',other:'ira'});
 for(const [id,slot] of [['dobek',1],['lena',3],['ira',0]])if(state().roster[id].startSlot!==slot)act({type:'place',id,slot});
 act({type:'accept',offerId:'late-toll'});moveTime();act({type:'begin'});
 note('before toll');
 for(const [id,to] of [['dobek','D2'],['lena','D6']]){
  pick('move',id,to);pick('guard',id);
 }
 while(field())pick('guard');
 note('after toll');
 const c=state();
 return {plan,orders,stages,wages:c.arrears,people:Object.values(c.roster).filter(u=>u.hp>0).map(u=>[u.id,u.hp])};
}
function stock(){
 const {pilot}=require('../campaign/proof/b17.cjs');
 return [null,'fuel','fuelManual'].map(priority=>{
  const {att,ready,orders}=pilot({priority,stewardship:true});
  return {priority,hour:att.hour,place:att.home,fuel:att.fuel,food:att.stock.food,
    lena:att.health.lena.hp,canMove:ready.canMove,cost:ready.fuel,orders};
 });
}
if(require.main===module){
 for(const plan of ['stay','park','care'])console.log(JSON.stringify(meeting(plan)));
 for(const entry of stock())console.log(JSON.stringify(entry));
}
module.exports={meeting,stock};
