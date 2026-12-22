'use strict';
// A local, per-view preview. It uses the same clock as a player and never
// changes a job. Skipping a routine bell is not permission to incur debt.
const B=require('../campaign/core.cjs');
const low=(u)=>!!u.injury||u.hp<10;
const live=c=>!c.pending&&!c.undertaking&&!c.travel&&!c.report&&c.home?.jobs&&!c.home.travel&&c.place===c.home.place;
function lineUp(c){
 const field=B.living(c), crew=c.home.crew;
 const onDuty=field.filter(u=>!u.injury).length;
 const available=crew.filter(id=>!low(c.roster[id])&&id!==c.home.work.lesson?.id);
 const count=onDuty+Math.min(8-field.length,available.length);
 return {onDuty,count,available};
}
function freeNow(c){
 if(!live(c))return [];
 const rest=B.preview(c,{type:'jobs'}).people.filter(p=>p.job==='idle').map(p=>p.id);
 const ids=lineUp(c).available.filter(id=>rest.includes(id));
 return ids;
}
function idle(c){
 if(!c.paused)return [];
 const ids=freeNow(c);
 return ids.length>1&&ids.length+B.living(c).length<=8?ids:[];
}
function plan(c){
 if(!live(c)||!c.home.crew.length)return null;
 const minimum=B.company.minimumSquad;
 const {count,available,onDuty}=lineUp(c);
 const common={count,available,onDuty,minimum,idle:idle(c),free:freeNow(c),targets:[],byPerson:{}};
 const sick=c.home.crew.filter(id=>low(c.roster[id]));
 const q=B.preview(c,{type:'quay'}), berth=q?.here&&q.patient?.left?q.patient:null;
 if((!sick.length||!c.home.jobs.levels.care)&&!berth)return common;
 let x=c.paused?B.dispatch(c,{type:'pause',paused:false}):c,first,last;
 for(let i=0;i<48&&x.hour<1e9;i++){
   x=B.dispatch(x,{type:'tick',hours:1});
   if(x.arrears>c.arrears){common.cut=x.hour;break;}
   const docked=x.paused&&berth?.ready===x.hour;
   if(x.paused&&!docked){common.cut=x.hour;break;}
   const events=x.home.jobs.log.filter(e=>e.hour===x.hour);
   const healed=events.filter(e=>e.code==='heal').map(e=>e.id);
   const patient=healed[0];
   for(const id of healed)common.byPerson[id]=x.hour;
   if(patient||docked){
     const at=lineUp(x),left=sick.filter(id=>low(x.roster[id]));
     const s={at:x.hour,count:at.count,patient:patient??null,free:freeNow(x),available:at.available,left,gold:x.gold,rations:x.rations};
     if(!docked&&patient&&s.available.length===1&&s.available[0]===patient){
       const next=B.preview(x,{type:'jobs'}).people.find(p=>p.id===patient);
       if(next)s.afterCare=next.job;
     }
     if(docked){
       // The bell is local; the person is still outside until an explicit pickup.
       // A cure and the pause may occur in the same tick.
       common.stop={kind:'boat',id:berth.id,at:x.hour,healed};
       common.cut=x.hour;
       last={...s,stop:common.stop};
       break;
     }
     if(count<minimum&&at.count>=minimum&&!first)first=s;
     last=s;
     if(!left.length)break;
   }
   if(events.some(e=>['trained','course'].includes(e.code))){common.pause=x.hour;break;}
   if(!berth&&!B.preview(x,{type:'jobs'}).people.some(p=>p.job!=='idle'))break;
 }
 if(first)common.targets.push(first);
 if(last&&last!==first&&(last.stop||!last.left.length))common.targets.push(last);
 return common;
}
function wait(c,cmd){
 if(!c.paused||c.hour!==cmd.from||!plan(c)?.targets.some(t=>t.at===cmd.at))throw Error('STALE_REST');
 return {campaign:B.dispatch(c,{type:'pause',paused:false}),battle:null,rallyUntil:cmd.at};
}
function join(c,cmd){
 const ids=idle(c);
 if(!ids.length||cmd.from!==c.hour||!Array.isArray(cmd.ids)||ids.length!==cmd.ids.length||ids.some((id,i)=>id!==cmd.ids[i]))throw Error('STALE_REST');
 for(const id of ids)c=B.dispatch(c,{type:'fieldJoin',id});
 return c;
}
module.exports={lineUp,plan,idle,freeNow,wait,join};

