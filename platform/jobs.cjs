'use strict';
// One deterministic rota. The scene, the CLI and the next hour ask the same
// question. The save stores work already done, not stale projections of a roster.
const home=require('../campaign/home.cjs'), wards=require('../campaign/wards.cjs');
const data=home.data, words=require('./jobs.json');
const ids=['care','teach','food','fuel'];
const eventCodes=['priority','wounded','heal','trained','food','fuel','dry','arrive','leave','course','cancel','stay','join','stopped'];
const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const error=code=>{throw Object.assign(Error(words.errors[code]??code),{code});};
const needs=u=>u&&(u.hp<10||u.injury);
const atWater=k=>k==='food'||k==='fuel';
const careTime=8, maxLog=12;
function initial(){
 return {levels:{care:2,teach:1,food:1,fuel:1},draw:{food:0,fuel:0},care:{},log:[],changes:0};
}
function note(s,code,id=null,amount=0,hour=s.hour){
 const j=s.home.jobs;
 if(!j)return;
 j.log.push({hour,code,id,amount,place:s.home.place});
 if(j.log.length>maxLog)j.log.splice(0,j.log.length-maxLog);
}
function sync(s){
 const h=s.home,j=h.jobs;
 if(!j)return;
 for(const id of Object.keys(j.care))if(!h.crew.includes(id)||!needs(s.roster[id]))delete j.care[id];
}
function depart(s){
 const j=s.home.jobs;
 if(!j)return;
 const lost=j.draw.food+j.draw.fuel;
 j.draw.food=j.draw.fuel=0;
 if(lost)note(s,'leave',null,lost);
}
function validate(s){
 const h=s.home,j=h.jobs;
 if(!j)return h.deck.schema===2;
 if(h.deck.schema!==3||h.stock.brine!==0||h.stock.compound!==0||h.work.policy!=='food'||h.work.elapsed!==0||h.work.pasteCarrierId!==null)return false;
 if(!only(j,['levels','care','draw','changes','log'])||!only(j.levels,ids)||!ids.every(k=>integer(j.levels[k],0,2))||
    !only(j.draw,['food','fuel'])||!integer(j.changes,0,1e9)||!j.care||Array.isArray(j.care)||typeof j.care!=='object'||
    !Array.isArray(j.log)||j.log.length>maxLog)return false;
 const max=h.travel?0:(data.periods[h.place]??1)-1;
 return ['food','fuel'].every(k=>integer(j.draw[k],0,max))&&
  Object.keys(j.care).every(k=>h.crew.includes(k)&&needs(s.roster[k])&&integer(j.care[k],1,careTime-1))&&
  j.log.every((e,i)=>only(e,['hour','code','id','amount','place'])&&integer(e.hour,i?j.log[i-1].hour:0,s.hour)&&
    eventCodes.includes(e.code)&&integer(e.amount,0,100)&&typeof e.place==='string'&&Object.hasOwn(require('../campaign/data/region.json').locations,e.place)&&
    (e.code==='priority'?ids.includes(e.id)&&integer(e.amount,0,2):e.id===null||typeof e.id==='string'&&Object.hasOwn(s.roster,e.id)));
}
function set(s,cmd){
 const j=s.home.jobs;
 if(!j||cmd.type!=='priority'||!ids.includes(cmd.job)||!integer(cmd.level,0,2)||s.home.mode==='fixed'&&cmd.job==='fuel')error('BAD_JOB');
 if(j.levels[cmd.job]===cmd.level)error('UNCHANGED_JOB');
 j.levels[cmd.job]=cmd.level;
 j.changes++;
 note(s,'priority',cmd.job,cmd.level);
}
// The only qualification is an actual rescue by this person. Reports
// contain no patient/medic pairing. Do not infer one from HP or wounds.
function roadCare(s,patients){
 const h=s.home;
 if(h.mode!=='mobile')return null;
 const known=[];
 for(const report of s.completed){
   if(report.relief)continue;
   for(const u of report.units){
     if(!u.dead&&!u.loaned&&u.marks.includes('rescued')&&!known.includes(u.id))known.push(u.id);
   }
 }
 const available=h.crew.filter(id=>known.includes(id)&&!s.roster[id].injury&&id!==h.work.lesson?.id);
 const target=patients.find(u=>available.some(id=>id!==u.id))?.id??null;
 const lead=target?available.find(id=>id!==target):null;
 const left=target?careTime-(h.jobs.care[target]||0):null;
 return {known,available,target,lead,left,enabled:h.jobs.levels.care!==0};
}
function arrange(s,route){
 const h=s.home,j=h.jobs,lesson=h.work.lesson,c=h.crew.map(id=>s.roster[id]);
 const period=data.periods[h.place]??0;
 const reserve=h.work.reserveFuelTo?home.reservation(s,h.work.reserveFuelTo,route):null;
 const rush=!!reserve&&!reserve.overCapacity&&reserve.missing>0;
 const people=[{id:'tola',name:words.civilian},...c.map(u=>({id:u.id,name:u.name})),...(s.maryna==='joined'?[{id:'maryna',name:'Maryna'}]:[])];
 const tasks=ids.map(id=>({id,level:j.levels[id],reason:null,workers:[],elapsed:0,total:0,left:null,target:null,
    priority:id==='fuel'&&rush?3:j.levels[id]}));
 const line=tasks.slice().sort((a,b)=>b.priority-a.priority);
 const patients=c.filter(needs).sort((a,b)=>a.hp-b.hp||a.id.localeCompare(b.id,'en'));
 const onRoad=roadCare(s,patients);
 let tap=null;
 const available=id=>people.some(p=>p.id===id&&!p.job);
 const hands=except=>people.filter(p=>!p.job&&p.id!==except&&
    (p.id==='tola'||p.id==='maryna'||!s.roster[p.id].injury&&p.id!==lesson?.id));
 const assign=(t,p,role)=>{
    p.job=t.id;p.role=role;p.site=atWater(t.id)?'still':t.id==='care'?'clinic':'yard';
    t.workers.push(p.id);
 };
 for(const t of line){
   const id=t.id;
   if(id==='care'){
     const patient=patients.find(u=>available(u.id)&&(!h.travel||!onRoad?.lead||u.id===onRoad.target));
     t.target=patient?.id??null;
     t.total=careTime;t.elapsed=j.care[t.target]||0;
     if(!patient)t.reason=patients.length?'busy':'healthy';
   }else if(id==='teach'){
     t.target=lesson?.id??null;t.elapsed=lesson?.elapsed||0;t.total=12;
     if(h.deck.modules.length<2)t.reason='noYard';
     else if(!lesson)t.reason='noLesson';
     else if(!available(lesson.id))t.reason='busy';
   }else{
     t.total=period;t.elapsed=j.draw[id];
     if(id==='fuel'&&h.mode==='fixed')t.reason='fixed';
     else if(!period)t.reason='noWater';
     else if(!wards.canWork(s))t.reason=s.h2.operating?'dry':'cut';
     else if(id==='food'?h.stock.food+3>data.foodCap:h.fuel>=data.fuelCap)t.reason='full';
     else if(tap)t.reason='otherTap';
   }
   if(h.travel&&(id!=='care'||!onRoad?.lead))t.reason='road';
   else if(!t.priority)t.reason='off';
   if(t.reason)continue;
   const staff=h.travel?people.find(p=>p.id===onRoad.lead):hands(t.target)[0];
   if(!staff){t.reason='short';continue;}
   assign(t,staff,'lead');
   if(t.target)assign(t,people.find(p=>p.id===t.target),'recipient');
   if(atWater(id))tap=t;
 }
 // A second free pair of hands can accelerate a batch. Never starve a
 // distinct primary task to do this; no manual pair selection is required.
 if(tap){
   const helper=hands(null)[0];
   if(helper&&tap.total-tap.elapsed>1)assign(tap,helper,'help');
 }
 for(const t of tasks){
   if(!t.workers.length)continue;
   t.rate=atWater(t.id)?t.workers.length:1;
   t.left=Math.ceil((t.total-t.elapsed)/t.rate);
 }
 for(const p of people){
   const t=tasks.find(t=>t.id===p.job);
   if(t)Object.assign(p,{elapsed:t.elapsed,total:t.total,left:t.left,target:t.target,rate:t.rate});
   else if(h.travel)Object.assign(p,{job:'ride',role:'rider',site:'wagon',elapsed:h.travel.elapsed,total:h.travel.duration,left:h.travel.duration-h.travel.elapsed,target:null});
   else Object.assign(p,{job:'idle',role:'rest',site:'rest',elapsed:0,total:0,left:null,target:null});
 }
 return {people,tasks,reserve,rush,onRoad};
}
function applyCare(s,t,hour){
 const j=s.home.jobs,u=s.roster[t.target];
 j.care[u.id]=t.elapsed+1;
 if(j.care[u.id]===careTime){
  const add=10-u.hp;
  u.injury=null;u.hp=10;delete j.care[u.id];
  note(s,'heal',u.id,add,hour);
 }
}
function advance(s,hours,finishLesson,route){
 const h=s.home,j=h.jobs;
 sync(s);
 for(let hour=s.hour-hours+1;hour<=s.hour;hour++){
   if(h.travel){
     const t=arrange(s,route).tasks.find(t=>t.id==='care');
     if(t.workers.length)applyCare(s,t,hour);
     h.travel.elapsed++;
     if(h.travel.elapsed===h.travel.duration){
       h.place=h.travel.to;h.travel=null;s.paused=true;
       note(s,'arrive',null,0,hour);
     }
     continue;
   }
   const a=arrange(s,route);
   for(const t of a.tasks){
     if(t.reason)continue;
     if(atWater(t.id)){
       j.draw[t.id]+=t.rate;
       if(j.draw[t.id]>=t.total){
         const yieldQty=t.id==='food'?3:Math.min(data.fuelPerBatch,data.fuelCap-h.fuel);
         j.draw[t.id]=0;
         if(t.id==='food')h.stock.food+=yieldQty;else h.fuel+=yieldQty;
         note(s,t.id,null,yieldQty,hour);
         wards.used(s);
         if(!wards.canWork(s))note(s,'dry',null,0,hour);
         if(t.id==='fuel'&&a.rush&&h.fuel>=a.reserve.fuel)note(s,'course',null,a.reserve.fuel,hour);
       }
     }else if(t.id==='care'){
       applyCare(s,t,hour);
     }else if(t.id==='teach'&&++h.work.lesson.elapsed===12){
       const {id,skill}=h.work.lesson;
       h.work.lesson=null;
       finishLesson(id,skill);
       note(s,'trained',id,0,hour);
     }
   }
 }
}
function view(s,route){
 const {people,tasks,reserve,rush,onRoad}=arrange(s,route);
 const p=people[0],wait=tasks.find(t=>t.reason==='dry');
 const summary=p.job==='idle'&&wait?words.dry:p.name+' · '+words.summary[p.job]+(p.left?' · '+p.left+' h':'');
 return {people,tasks,reserve,rush,onRoad,summary,log:s.home.jobs.log.map(e=>({...e})),changes:s.home.jobs.changes};
}
module.exports={initial,advance,validate,view,note,set,depart,sync};

