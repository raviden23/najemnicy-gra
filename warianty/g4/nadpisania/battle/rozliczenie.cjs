'use strict';
const field=require('./field.cjs');
const movable=new Set(['move','disengage','return','pasteMove']);
const orders=new Set([...movable,'attack','guard','rescue','relieve','pickup','deliver','relay','handoff']);
const byId=(a,b)=>a<b?-1:a>b?1:0;
const isHex=x=>typeof x==='string'&&Object.hasOwn(field.coords,x);

// Reconstruct only positions witnessed by the surviving journal.
// Reversing movement does not inspect the seed or replay an order.
function positions(b){
 const current=new Map(b.units.filter(u=>isHex(u.at)).map(u=>[u.id,u.at]));
 const hp=new Map(b.units.map(u=>[u.id,u.hp]));
 const snapshot=()=>new Map([...current].filter(([id])=>hp.get(id)>0));
 const rows=new Array(b.feed.length+1);
 rows[b.feed.length]=snapshot();
 for(let i=b.feed.length-1;i>=0;i--){
  const e=b.feed[i];
  rows[i]=snapshot();
  if(movable.has(e.type)&&isHex(e.from))current.set(e.actor,e.from);
  else if(e.type==='relieve'&&isHex(e.from)&&isHex(e.to)){
   current.set(e.actor,e.from);
   current.set(e.target,e.to);
  }else if(e.type==='rescue'){
   hp.set(e.target,0);
   const drop=b.feed.slice(0,i).findLast(x=>x.type==='attack'&&x.target===e.target&&x.effect?.down);
   if(isHex(drop?.to))current.set(e.target,drop.to);
   else current.delete(e.target);
  }else if(e.type==='attack'&&hp.has(e.target))hp.set(e.target,hp.get(e.target)+(e.effect?.hp||0));
  else if(e.type==='fordReserve')current.delete(e.actor);
 }
 return rows;
}
function context(b,unitById,coords,i,round,at,except){
 if(!isHex(at))return null;
 const own=b.units.filter(x=>x.side==='player'&&x.id!==except&&isHex(coords.get(x.id)))
   .sort((a,z)=>field.dist(coords.get(a.id),at)-field.dist(coords.get(z.id),at)||byId(a.id,z.id))[0];
 if(!own)return null;
 const last=b.feed.slice(0,i+1).findLast(e=>e.round===round&&e.actor===own.id&&orders.has(e.type));
 const complete=b.feed.length<128||round>b.feed[0]?.round;
 const action=last?{type:last.type,...(last.target&&unitById.get(last.target)?{target:unitById.get(last.target).name}:{}),...(movable.has(last.type)&&isHex(last.to)?{to:last.to}:{})}:complete?{type:'none'}:null;
 return {name:own.name,distance:field.dist(coords.get(own.id),at),action};
}
function moments(b){
 const seal=b?.convoy?.reason;
 if(!b?.outcome||!Array.isArray(b.feed)||b.missionId!=='ford'||!b.convoy?.moving||!seal)return [];
 const feed=b.feed,units=new Map(b.units.map(u=>[u.id,u]));
 const hit=b.hands?.interruptions.at(-1);
 const broken=hit?{kind:'interrupted',round:hit.round,at:hit.to,family:hit.no,
   who:units.get(hit.actor)?.name,foe:units.get(hit.foe)?.name}:null;
 const withBroken=rows=>broken?[...rows.slice(0,2),broken]:rows;
 const clear=b.convoy.clear;
 // Keep the normal win report for a final step in the very same round.
 // Automatic time after the last blow must never supply an idle soldier.
 if(clear&&((seal.kind==='completed'&&clear.start<seal.round)||seal.kind==='dusk')){
  const last=feed.findLast(e=>e.type==='attack'&&e.effect?.down&&e.round<=clear.start&&
   units.get(e.actor)?.side==='player'&&units.get(e.target)?.side==='enemy');
  const march={kind:'march',round:seal.round,at:null,remaining:b.progress.total-b.progress.done,near:null};
  if(!last)return withBroken([march]);
  return withBroken([{kind:'lastRaider',round:last.round,at:isHex(last.to)?last.to:null,
   who:units.get(last.actor).name,foe:units.get(last.target).name,near:null},march]);
 }
 const coords=positions(b),chosen=[],used=new Set();
 const last=predicate=>feed.findLastIndex(predicate);
 const remaining=[...(seal.remaining||[])].sort((a,z)=>a.no-z.no)[0];
 const ownDown=e=>e.type==='attack'&&e.effect?.down&&units.get(e.target)?.side==='player';
 const insert=(i,row,except)=>{
  if(chosen.length>=3||used.has(i))return;
  used.add(i);
  const {at,round}=row;
  chosen.push({...row,at:isHex(at)?at:null,near:context(b,units,coords[i]||coords.at(-1),i,round,at,except)});
 };
 const cross=i=>{
  const e=feed[i];
  if(chosen.some(x=>x.kind==='cross'&&x.round===e.round&&x.at===e.to&&x.who===(units.get(e.actor)?.name??null)))return;
  insert(i,{kind:'cross',round:e.round,at:e.to,family:e.no,who:units.get(e.actor)?.name??null});
 };
 const down=i=>{
  const e=feed[i];
  insert(i,{kind:'down',round:e.round,at:e.to,who:units.get(e.target)?.name??null,foe:units.get(e.actor)?.name??null},e.target);
 };
 if(seal.kind==='completed'){
  const i=last(x=>x.type==='familyCross');
  if(i>=0)cross(i);
  else insert(feed.length,{kind:'completed',round:seal.round,at:null});
 }else if(seal.kind==='noEscort'){
  const i=last(ownDown);
  if(i>=0)down(i);
  else insert(feed.length,{kind:'noEscort',round:seal.round,at:remaining?.at??null});
 }else if(seal.kind==='withdraw'){
  insert(feed.length,{kind:'withdraw',round:seal.round,at:remaining?.at??null,
    family:remaining?.no??null,observed:b.history?.at(-1)?.type==='retreat'});
 }else if(seal.kind==='dusk'){
  insert(feed.length,{kind:'dusk',round:seal.round,at:remaining?.at??null,family:remaining?.no??null});
 }
 for(let i=0;i<feed.length&&chosen.length<3;i++)if(ownDown(feed[i]))down(i);
 if(seal.kind==='completed')for(let i=feed.length-1;i>=0&&chosen.length<3;i--)
  if(feed[i].type==='familyCross')cross(i);
 return withBroken(chosen);
}
module.exports={moments};
