'use strict';
// A description only. All live figures use the same read paths as the engine.
const field=require('./field.cjs'), impact=require('./impact.cjs'), condition=require('./condition.cjs');
const {heavy,softExtra}=require('./data/rules.json'),words=require('./pl.json');
function card(b,u){
 const w=field.weapon(u), a=field.armor(u);
 const odds=impact.chances(w.hit,w.graze,0);
 const light=field.armor({...u,equipment:{...u.equipment,armorId:'coat'}});
 return {min:w.min,max:w.range,full:odds.full,graze:odds.graze,damage:w.damage,chip:w.chip,
   effort:condition.spend(u,'attack',w.effort).effort-u.effort,
   moveEffort:condition.spend(u,'move',0,field.mass(b,u)).effort-u.effort,
   softExtra:field.mass(b,u)>=heavy&&field.terrain(b).soft?.length?softExtra:0,
   armorLeft:u.equipment.durability, armorMax:a.durability,
   stride:condition.movement(u,a.stride),baseStride:a.stride,lightStride:light.stride,mass:field.mass(b,u)};
}
function fields(n){return n+' '+(n===1?'pole':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'pola':'pól');}
// Explain the *current* legal order list. This does not propose a future turn.
function refusal(b,u,type,query={},legal=[],display){
 const say=(key,vars={})=>display?.(key,vars)??(key==='trackHeavy'?words.trackHeavy:words.previewRefusals[key]).replace(/\{(\w+)\}/g,(_,k)=>vars[k]??'');
 const {target,to,trace,parcel}=query;
 const matching=legal.some(c=>c.type===type&&(type==='retreat'||c.actor===u?.id)&&Object.entries(query).every(([k,v])=>v==null||c[k]===v));
 if(matching)return '';
 if(b.outcome)return say('ended');
 if(type==='retreat')return say('retreat');
 if(b.side!=='player')return say('enemy');
 if(!u||!field.alive(u))return say('down');
 if(!u.ready)return say('spent',{name:u.name});
 if(b.active&&b.active!==u.id)return say('other',{name:b.units.find(x=>x.id===b.active)?.name||say('another')});
 const v=b.units.find(x=>x.id===target), carrying=field.carried(b,u), parcels=b.parcels;
 const here=parcels.filter(x=>x.at===u.at&&(!parcel||x.id===parcel));
 const partner=field.standing(b,u.side).some(x=>field.adjacent(x.at,u.at)&&!field.carried(b,x)&&(!target||x.id===target));
 if(['move','disengage','pasteMove','return'].includes(type)&&b.active)return say('moved');
 if(type==='attack'){
   if(b.fordWithdrawal)return say('withdraw');
   if(!v)return say('noTarget');
   if(!field.alive(v)||v.side===u.side)return say('targetDown');
   const distance=field.dist(u.at,v.at),w=field.weapon(u);
   if(distance<w.min)return say('near',{range:fields(w.min)});
   if(distance>w.range)return say('far',{range:fields(w.range)});
 }
 if(type==='move'||type==='disengage'||type==='pasteMove'){
   if(type==='pasteMove'&&b.supply?.pasteCarrierId!==u.id)return say('notPaste');
   if(type==='pasteMove'&&b.supply?.pasteUsed)return say('usedPaste');
   if(to){
     if(to===u.at)return say('same');
     if(field.terrain(b).blocked.includes(to))return say('water');
     if(field.standing(b).some(x=>x.at===to))return say('taken');
     const route=field.routes(b,u)[to];
     if(!route)return field.tied(b,u)&&!field.adjacent(u.at,to)?say('contact'):say('noWay');
     if(type==='pasteMove'&&(route.breakAway||route.vein))return say('pasteRoute');
   }
 }
 if(type==='return'){
   const paths=field.readyPaths(b,u);
   const reasons={far:say('traceFar'),blocked:say('traceTaken'),heavy:say('traceHeavyFallback'),moved:say('traceMoved'),spent:say('traceSpent')};
   const row=paths.find(x=>x.id===trace);
   if(trace&&!row||!paths.length)return say('traceGone');
   if(row?.reason==='heavy')return say('trackHeavy',{mass:row.weight,weight:row.weight,capacity:row.capacity});
   if(row?.reason)return reasons[row.reason];
 }
 if(type==='rescue'){
   const fallen=b.units.filter(x=>x.side===u.side&&x.hp===0&&!x.saved);
   if(!fallen.length||target&&!fallen.some(x=>x.id===target))return say('noFallen');
   return say('rescue');
 }
 if(type==='relieve'){
   if(!u.skills.includes('relieve'))return say('noRelieve');
   if(b.fordWithdrawal)return say('relieveWithdraw');
   if(carrying||v&&field.carried(b,v))return say('relieveParcel');
   return say('relieve');
 }
 if(['pickup','relay','handoff','deliver'].includes(type)){
   if(!parcels.length)return say('noParcels');
   if(type==='pickup'||type==='relay'){
     if(carrying)return say('carrying');
     if(!here.length)return say('noParcelHere');
     if(type==='relay'){
       if(!u.skills.includes('relay'))return say('noRelay');
       if(here.every(x=>x.passedRound===b.round))return say('passed');
       if(!partner)return say('noPartner');
     }
   }else{
     if(!carrying)return say('needParcel');
     if(type==='deliver')return say('deliver');
     if(carrying.passedRound===b.round)return say('passed');
     if(!partner)return say('noPartner');
   }
 }
 return say('unavailable');
}
function afterHit(e,u){
 return {hp:u.hp-(e.hp||0),armor:u.equipment.durability-(e.armor||0)};
}
module.exports={card,refusal,afterHit};
