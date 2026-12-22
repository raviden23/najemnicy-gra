'use strict';
// Both displays are previews. Only the explicitly labelled comparison models
// resuming ordinary pauses. Neither view resumes through an unpayable bill.
const B=require('../campaign/core.cjs');
const {handoff}=require('./handoff.cjs');
const F=require('../app/flow.cjs');
function projection(c,now,rallyUntil){
 const left=now.people[0].left;
 const span=c.home.travel&&now.onRoad?.lead&&now.onRoad.enabled?Math.min(left,now.onRoad.left):left;
 if(!span||c.report||c.pending)return null;
 let g=F.open(c.paused?B.dispatch(c,{type:'pause',paused:false}):c);
 if(rallyUntil)g.rallyUntil=rallyUntil;
 const end=c.hour+span;
 while(g.campaign.hour<end&&g.campaign.hour<1e9){
   const old=g.campaign;
   g=F.transition(g,{type:'tick',hours:1});
   const n=g.campaign;
   if(n.hour<=old.hour)return null;
   const debt=n.arrears>old.arrears?n.arrears-old.arrears:0;
   const arrival=(old.travel&&!n.travel)||(old.home.travel&&!n.home.travel);
   if(n.paused||debt||arrival||n.hour===end){
     return {...B.preview(n,{type:'jobs'}),food:n.home.stock.food,fuel:n.home.fuel,
       change:arrival?handoff(old,n):null,hour:n.hour,stopped:n.paused,debt,arrival:!!arrival,early:n.hour<end};
   }
 }
 return null;
}
function lesson(c,id){
 let n=c;
 for(let i=1;i<=48&&n.hour<1e9;i++){
   if(n.paused)n=B.dispatch(n,{type:'pause',paused:false});
   const old=n;
   n=B.dispatch(n,{type:'tick',hours:1});
   if(n.hour<=old.hour)return null;
   if(n.arrears>c.arrears)return {bill:n.hour};
   if(!n.home.work.lesson)return {at:n.hour,hp:n.roster[id].hp};
 }
 return null;
}
function conflict(c,now){
 const id=c.home.work.lesson?.id,u=c.roster[id];
 if(!u||c.pending||c.report||c.travel||c.home.travel||c.undertaking||c.place!==c.home.place||
    !c.home.jobs.levels.teach||!c.home.crew.some(id=>c.roster[id].injury||c.roster[id].hp<10))return null;
 // The patient need not be the student. A sole caregiver can also be
 // the only available teacher; a second pair of hands may rejoin in time.
 const a=now.tasks.find(t=>t.id==='care');
 if(!a)return null;
 const level=a.level?0:2;
 const alt=B.dispatch(c,{type:'priority',job:'care',level});
 const first=lesson(c,id),second=lesson(alt,id);
 if(!first||!second||(first.at===second.at&&first.hp===second.hp&&first.bill===second.bill))return null;
 return {id,name:u.name,first,second,level};
}
module.exports={projection,conflict};
