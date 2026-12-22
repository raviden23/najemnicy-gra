'use strict';
const data=require('./data/home.json');
const layout=require('../platform/layout.cjs');
const wards=require('./wards.cjs');
const jobs=()=>require('../platform/jobs.cjs');
const own=(o,k)=>Object.hasOwn(o,k);
function initial(start,mode='mobile',settlement='legacy'){
 const crew=settlement==='crew', deck=crew?layout.initial('crew'):layout.initial();
 return {mode,place:start,travel:null,mass:layout.evaluate(deck).mass,fuel:data.fuel,stock:{brine:0,compound:0,food:0},crew:[],deck,work:{policy:crew?'food':'stock',elapsed:0,lesson:null,pasteCarrierId:null,reserveFuelTo:null},...(crew?{jobs:jobs().initial()}:{})};
}
const validMode=mode=>mode==='mobile'||mode==='fixed';
const position=s=>s.home?.place??'home';
function dockedAt(s,node){return !s.home?.travel&&position(s)===node;}
function meet(s){return dockedAt(s,s.place)&&!s.travel&&!s.pending&&!s.undertaking;}
function quote(state,to,route){
 const h=state.home, p=route(h.place,to);
 if(!p)return null;
 const hours=p.hours*data.timeMultiplier+(h.jobs?Math.ceil(p.hours*Math.max(0,h.mass-6)/3):0), fuel=Math.ceil(hours*(h.mass+data.fuelBase)/data.fuelDivisor);
 return {from:h.place,to,path:p.path,hours,fuel,canMove:!!hours&&h.mode==='mobile'&&!h.travel&&h.fuel>=fuel&&!state.pending};
}
function reservation(s,to,route){
 const at=s.home, destination=typeof to==='string'?quote(s,to,route):null;
 if(at.mode!=='mobile'||!destination?.hours)return null;
 return {...destination,missing:Math.max(0,destination.fuel-at.fuel),overCapacity:destination.fuel>data.fuelCap};
}
function batch(s,route){
 const h=s.home,r=h.work.reserveFuelTo?reservation(s,h.work.reserveFuelTo,route):null;
 const policy=r&&!r.overCapacity&&r.missing?'fuel':h.work.policy;
 if(h.jobs||h.travel||!data.periods[h.place]||!wards.canWork(s)||!layout.evaluate(h.deck).active.includes('still'))return null;
 if(policy==='fuel'&&h.fuel<data.fuelCap)return {id:'fuel',qty:Math.min(data.fuelPerBatch,data.fuelCap-h.fuel)};
 if(policy==='food'&&h.stock.food+3<=data.foodCap)return {id:'food',qty:3};
 if(policy==='paste'&&h.stock.compound<data.compoundCap)return {id:'compound',qty:1};
 if(h.stock.brine<data.brineCap)return {id:'brine',qty:1};
 return null;
}
function status(s,route){
 const h=s.home, layoutState=layout.evaluate(h.deck), period=data.periods[h.place]??null;
 return {...layoutState,period,meeting:meet(s),until:period===null?null:period-h.work.elapsed,
   canDraw:wards.canWork(s),ward:s.h2.active?s.h2.sites[h.place]??null:null,
   reserve:route?reservation(s,h.work.reserveFuelTo,route):null, nextBatch:route?batch(s,route):null};
}
function advance(state,hours,finishLesson,route){
 const h=state.home,t=h.travel;
 if(h.jobs){jobs().advance(state,hours,finishLesson,route);return;}
 if(t){
   // A settlement can span an earlier arrival. The campaign already
   // charged upkeep for the whole span; only dockside work resumes here.
   const moving=Math.min(hours,t.duration-t.elapsed);
   t.elapsed+=moving;
   if(t.elapsed<t.duration)return;
   h.place=t.to;h.travel=null;h.work.elapsed=0;state.paused=true;
   hours-=moving;
   if(!hours)return;
 }
 const m=status(state), w=h.work;
 if(m.active.includes('yard')&&w.lesson){
   w.lesson.elapsed=Math.min(12,w.lesson.elapsed+hours);
   if(w.lesson.elapsed===12){const {id,skill}=w.lesson;w.lesson=null;finishLesson(id,skill);}
 }
 if(!m.active.includes('still')||!m.period||!wards.canWork(state))return;
 w.elapsed+=hours;
 while(w.elapsed>=m.period&&wards.canWork(state)){
   w.elapsed-=m.period;
   const product=batch(state,route);
   if(!product)continue;
   if(product.id==='fuel')h.fuel+=product.qty;
   else h.stock[product.id]+=product.qty;
   wards.used(state);
 }
 if(!wards.canWork(state))w.elapsed=0;
}
function validate(s,locations,route,integer,same){
 const h=s.home;
 if(!h||!validMode(h.mode)||!own(locations,h.place)||!layout.valid(h.deck)||h.mass!==layout.evaluate(h.deck).mass||!integer(h.fuel,0,data.fuelCap)||
   !Array.isArray(h.crew)||h.crew.length+Number(s.maryna==='joined')>(h.jobs?3:1)||new Set(h.crew).size!==h.crew.length||h.crew.some(id=>!own(s.roster,id)||s.roster[id].dead)||
   !integer(h.stock?.brine,0,data.brineCap)||!integer(h.stock?.food,0,data.foodCap)||!integer(h.stock?.compound,0,data.compoundCap)||
   !data.policy.includes(h.work?.policy)||!integer(h.work.elapsed,0,(data.periods[h.place]??1)-1)||
   (h.work.lesson!==null&&(!h.work.lesson||!h.crew.includes(h.work.lesson.id)||!["relay","relieve"].includes(h.work.lesson.skill)||s.roster[h.work.lesson.id].skills.some(k=>k==="relay"||k==="relieve")||!integer(h.work.lesson.elapsed,0,11)||!h.deck.modules.some(m=>m.kind==="yard")))||
   (h.work.pasteCarrierId!==null&&(!h.stock.compound||!own(s.roster,h.work.pasteCarrierId)||s.roster[h.work.pasteCarrierId].dead||h.crew.includes(h.work.pasteCarrierId))))return false;
 if(own(h,'jobs')){
   if(!h.jobs||h.deck.schema!==3||h.work.policy!=='food'||h.work.elapsed!==0||h.stock.brine||h.stock.compound||h.work.pasteCarrierId!==null||!jobs().validate(s))return false;
 }else if(h.deck.schema===3)return false;
 if(h.mode==='fixed'&&(h.place!=='home'))return false;
 if(h.work.reserveFuelTo!==null&&(!h.work.reserveFuelTo||!own(locations,h.work.reserveFuelTo)||
   h.work.reserveFuelTo===h.place||h.mode!=='mobile'||h.travel))return false;
 if(h.travel===null)return true;
 if(!h.travel||h.mode!=='mobile')return false;
 const t=h.travel, q=quote(s,t.to,route);
 return q&&t.from===h.place&&q.hours===t.duration&&q.fuel===t.fuel&&h.fuel+q.fuel<=data.fuelCap&&q.hours>0&&
  integer(t.elapsed,0,t.duration-1)&&same(q.path,t.path);
}
module.exports={initial,validMode,position,dockedAt,meet,quote,reservation,status,advance,validate,data};
