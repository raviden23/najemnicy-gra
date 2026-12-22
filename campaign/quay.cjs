'use strict';
// The manifest is an account given to the customer. A courier is named only
// on a real delivery, never inferred from XP, kill count or who survived.
const field=require('../battle/field.cjs');
const pl=require('./quay.json');
const terms=require('./data/quay.json');
const initial=from=>({from,boat:null});
const recover=e=>field.mission({missionId:'recover',offerId:e.offerId}).parcels;
const received=r=>r.disposition==='hand'||r.disposition==='secured';
function validManifest(e,mission){
 if(mission!=='recover')return !Object.hasOwn(e,'manifest');
 const order=recover(e), rows=e.manifest;
 return Array.isArray(rows)&&rows.length===order.length&&e.progress.total===order.length&&Array.isArray(e.units)&&
   !(rows.some(r=>r?.disposition==='secured')&&rows.some(r=>r?.disposition==='left'))&&
   rows.filter(r=>r&&received(r)).length===e.progress.done&&
   order.every((p,i)=>{
     const r=rows[i];
     if(!r||r.id!==p.id||Object.keys(r).length!==3||!['secured','hand','lost','left'].includes(r.disposition))return false;
     if(r.disposition==='hand')return typeof r.courier==='string'&&e.units.some(u=>u?.id===r.courier&&u.marks?.includes('carried'));
     return r.courier===null&&(r.disposition!=='secured'||e.outcome!=='retreat');
   });
}
function validRegistry(s){
 const q=s.quay;
 return q&&Object.keys(q).length===2&&Number.isSafeInteger(q.from)&&q.from>0&&q.from<=s.serials.battle+1&&Object.hasOwn(q,'boat');
}
function lines(s,e){
 if(!e?.manifest)return [];
 return recover(e).map(({name,icon},i)=>{
   const r=e.manifest[i];
   return {name,icon,detail:r.courier?s.roster[r.courier].name:pl[r.disposition]};
 });
}
// Only the manifest of this specific disputed shipment is admissible.
// A second seal at the mill is not a replacement for the missing document.
const proof=s=>s.completed.find(e=>e.offerId===terms.job&&e.manifest);
const owns=(source,id)=>!!source?.manifest.some(p=>p.id===id&&received(p));
const outside=s=>{const q=s.quay?.boat;return q?.kind==='bed'&&q.returned===null?q.id:null;};
const remaining=s=>outside(s)?Math.max(0,s.quay.boat.at+terms.hours-s.hour):0;
const canCollect=s=>!!(outside(s)&&!remaining(s)&&!s.travel&&!s.pending&&s.place===terms.port&&!s.undertaking);
const dueHere=s=>!s.travel&&!s.undertaking&&s.place===terms.port?remaining(s)||Infinity:Infinity;
function advance(s,hours){
 const b=s.quay?.boat;
 if(outside(s)&&s.hour-hours<b.at+terms.hours&&s.hour>=b.at+terms.hours){
   const u=s.roster[b.id]; u.hp=10;u.injury=null;
 }
}
function quote(s,team,upkeep,route,job){
 const source=proof(s),bed=owns(source,terms.bed),ferry=owns(source,terms.ferry);
 if(!bed&&!ferry)return null;
 const b=s.quay.boat,here=s.place===terms.port&&!s.travel&&!s.pending;
 const usable=here&&!s.undertaking&&!b, ride=terms.ride, end=s.hour+ride;
 const patient=outside(s)&&s.roster[outside(s)];
 const course={from:terms.port,to:terms.to,hours:ride,path:[terms.port,terms.to],...upkeep(s,ride)};
 return {source:source.battleId,bed,ferry,here,usable,kind:b?.kind||null,at:b?.at??null,
  patient:patient?{id:patient.id,name:patient.name,hp:patient.hp,left:remaining(s),ready:b.at+terms.hours}:null,
  candidates:team.filter(u=>u.hp<10||u.injury).map(u=>({id:u.id,name:u.name,hp:u.hp})),
  depart:team.length,bedHours:terms.hours,ready:s.hour+terms.hours,careBill:upkeep(s,terms.hours),
  route:course,arrival:end,road:route(terms.port,terms.to).hours,
  early:job?.earlyUntil??null,bonus:job?.earlyBonus||0};
}
function validate(s){
 const x=s.quay.boat,t=s.travel;
 if(!x)return x===null&&(!t||!Object.hasOwn(t,'ferry'));
 const event=proof(s);
 if(!event||x.source!==event.battleId||!Number.isSafeInteger(x.at)||x.at<event.hour||x.at>s.hour)return false;
 if(x.kind==='ferry'){
   if(s.completed.some(e=>e.hour>x.at&&e.hour<=x.at+terms.ride))return false;
   if(Object.keys(x).length!==3||!owns(event,terms.ferry))return false;
   const left=x.at+terms.ride-s.hour;
   if(left<=0)return (!t||!Object.hasOwn(t,'ferry'))&&(left!==0||s.place===terms.to);
   return !!(t&&t.ferry===true&&t.from===terms.port&&t.to===terms.to&&t.duration===terms.ride&&
    t.elapsed===s.hour-x.at&&Array.isArray(t.path)&&t.path.length===2&&t.path[0]===t.from&&t.path[1]===t.to&&!s.undertaking);
 }
 if(x.kind!=='bed'||Object.keys(x).length!==7||!owns(event,terms.bed)||t&&Object.hasOwn(t,'ferry'))return false;
 if(typeof x.id!=='string'||!Object.hasOwn(s.roster,x.id)||!Number.isSafeInteger(x.hp)||x.hp<1||x.hp>10||
    ![null,'wound'].includes(x.injury)||x.hp===10&&!x.injury)return false;
 const finish=x.at+terms.hours;
 if(x.returned!==null&&(!Number.isSafeInteger(x.returned)||x.returned<finish||x.returned>s.hour))return false;
 if(s.completed.some(e=>!e.relief&&e.hour>x.at&&(x.returned===null||e.hour<=x.returned)&&e.units.some(y=>y.id===x.id)))return false;
 if(x.returned!==null)return true;
 if(s.home.work.lesson?.id===x.id)return false;
 const u=s.roster[x.id];
 return !u.dead&&!s.home.crew.includes(u.id)&&s.home.work.pasteCarrierId!==u.id&&
   u.hp===(s.hour<finish?x.hp:10)&&u.injury===(s.hour<finish?x.injury:null);
}
module.exports={canCollect,initial,validManifest,validRegistry,lines,outside,remaining,dueHere,advance,quote,validate};
