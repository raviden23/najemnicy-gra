'use strict';
// A passenger may become the patient on arrival. Read the last working
// hour, not the pair staffing the room at departure (it can change en route).
const B=require('../campaign/core.cjs');
function handoff(before,after){
 if(!before.home.travel||after.home.travel||!before.home.jobs||after.hour!==before.hour+1)return null;
 const duty=B.preview(before,{type:'jobs'}).tasks.find(t=>t.id==='care');
 if(!duty.workers.length)return null;
 const progress=after.home.jobs.care[duty.target];
 if(!progress)return null;
 const {people,tasks}=B.preview(after,{type:'jobs'});
 const care=tasks.find(t=>t.id==='care');
 if(care.workers.length&&care.target===duty.target)return null;
 const names=Object.fromEntries(people.map(u=>[u.id,u.name]));
 return {at:after.hour,patient:names[duty.target],progress,total:duty.total,
  by:names[care.workers[0]]||null,next:care.workers.length?names[care.target]:null};
}
function describe(t){
 return (t.next?t.by+' → '+t.next:'Przerwa w opiece')+'. '+t.patient+' czeka ('+t.progress+'/'+t.total+').';
}
module.exports={handoff,describe};
