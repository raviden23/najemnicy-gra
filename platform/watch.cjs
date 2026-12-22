'use strict';
const B=require('../campaign/core.cjs'),p=require('./jobs.json'),q=require('./cut.json'),{reason}=require('./cut.cjs');
// The shift answers only for work now. A separate food warning compares
// what's ready BEFORE the next debit. Neither assigns a worker on its own.
const Meal=require('./meal.cjs');
function order(value){
 const [what,key,arg]=value.split(':');
 switch(what){
  case 'stay':return {type:'swapHome',stay:key,join:null};
  case 'join':return {type:'fieldJoin',id:key};
  case 'level':return {type:'priority',job:key,level:Number(arg)};
  case 'course':return {type:'reserveFuel',to:key};
  case 'cancelCourse':return {type:'reserveFuel',to:null};
  case 'invite':return {type:'joinMaryna'};
  case 'dismiss':return {type:'releaseMaryna',confirm:true};
 }
 return null;
}
function describe(c,before,value,food=Meal.forecast(c)){
 const cmd=order(value);
 if(!cmd)return null;
 const next=B.dispatch(c,cmd);
 const after=B.preview(next,{type:'jobs'});
 const actor=id=>after.people.find(u=>u.id===id)?.name??before.people.find(u=>u.id===id)?.name??c.roster[id].name;
 const parts=[],lost=[],fresh=[];
 const course=cmd.type==='reserveFuel';
 if(cmd.type==='fieldJoin'&&c.home.jobs.care[cmd.id])parts.push(actor(cmd.id)+' · '+q.erase+' '+c.home.jobs.care[cmd.id]+' h');
 if(cmd.type==='swapHome'){
   const left=B.living(next).length;
   if(left<B.company.minimumSquad)parts.push(q.inField+' '+left+'/'+B.company.minimumSquad);
 }
 if(cmd.type==='joinMaryna')parts.push(actor('maryna')+ ' · +1 '+q.meal.replace('{h}',B.company.rationsEveryHours));
 if(cmd.type==='releaseMaryna')parts.push(q.oneWay);
 const important=t=>t.id===cmd.job||course&&t.id==='fuel';
 for(const t of after.tasks){
   const old=before.tasks.find(o=>o.id===t.id);
   if(!t.workers.length){
     if(old.workers.length)lost.push(p.names[t.id]+' · '+q.paused);
     continue;
   }
   if(old.workers.join(' ')===t.workers.join(' ')&&old.left===t.left)continue;
   const all=t.workers.map(actor).join(t.target?' → ':' + ');
   const when=old.left&&old.left!==t.left?old.left+'→'+t.left:t.left;
   const lead=p.names[t.id]+': '+all+' · '+when+' h';
   if(important(t))fresh.unshift(lead);else fresh.push(lead);
 }
 if(!fresh.length&&!lost.length){
   const job=after.tasks.find(important);
   if(course&&cmd.to&&!after.reserve?.missing)parts.push(q.enough);
   else if(job?.reason&&(!cmd.job||job.reason!=='off'))parts.push(p.names[job.id]+': '+reason(job.reason));
   else if(cmd.type==='swapHome'||cmd.type==='fieldJoin'){
    const id=cmd.stay||cmd.id;
    const destination=cmd.type==='swapHome'?q.rest:p.group;
    parts.push(actor(id)+' → '+destination);
   }
   if(!parts.length)parts.push(q.same);
 }
 const u=before.onRoad,r=after.onRoad;
 if(!c.home.travel&&r?.lead&&r.enabled&&(!u?.enabled||u.lead!==r.lead||u.target!==r.target))
   parts.push('Gdy ruszy dom: '+actor(r.lead)+' → '+actor(r.target)+' · '+r.left+' h');
 else if(!c.home.travel&&u?.lead&&u.enabled&&(!r?.lead||!r.enabled))parts.push('Gdy ruszy dom: opieka stanie');
 const change=Meal.diff(food,Meal.forecast(next));
 const rows=[...parts,...fresh,...lost,...(change?[change]:[])];
 return {text:q.after+' '+rows.join('  /  '),rows,after};
}
function attach(el){
 const strip=el.querySelector('[data-cu-notice]');
 if(!strip)return;
 const members=[...el.querySelectorAll('[data-cu-shift]')];
 for(const entry of members){
   const on=()=>{strip.textContent=entry.dataset.cuShift;strip.hidden=false;};
   const off=()=>{if(strip.textContent===entry.dataset.cuShift){strip.hidden=true;strip.textContent='';}};
   entry.addEventListener('pointerenter',on);entry.addEventListener('pointerleave',off);
   entry.addEventListener('focus',on);entry.addEventListener('blur',off);
 }
}
module.exports={order,describe,attach};

