'use strict';
const P=require('./policy.cjs');
const role=(v,a)=>v.order[{'N-L':0,'N-S':1,'N-K':2}[a]];
const isNaive=a=>a.startsWith('N-');
const rank=(x,y)=>{for(let i=0;i<x.length;i++){if(x[i]<y[i])return -1;if(x[i]>y[i])return 1;}return 0;};
const hex=c=>[c.charCodeAt(0)-65,Number(c.slice(1))];
function assign(v,arm,last){return isNaive(arm)?role(v,arm):P.assign(v,arm,last);}
function decide(v,arm,escort){
 if(!isNaive(arm))return P.decide(v,arm,escort);
 if(v.actor.id!==escort)return P.decide(v,'P',null);
 const me=v.actor;
 const g=[...v.groups].filter(g=>g.status==='escort'&&g.step).sort((a,b)=>a.no-b.no)[0];
 const q=g?.step, all=P.possibilities(v,me.id);
 const options=all.filter(o=>o.action?.type==='guard');
 const here=options.find(o=>!o.spot.order);
 if(!here)throw Error('Missing legal holding/neutral end');
 let reason, pick=here;
 if(q){
  const ds=o=>P.d(o.spot.to,q);
  const tie=o=>[o.spot.cost,Number(!!o.spot.order),Number(o.spot.order?.type==='return'),...hex(o.spot.to)];
  const cover=options.filter(o=>ds(o)<=1);
  if(cover.length){pick=[...cover].sort((a,b)=>rank(tie(a),tie(b)))[0];reason=pick.spot.order?'move-cover':'cover-here';}
  else{
   const towards=options.filter(o=>ds(o)<P.d(me.at,q));
   if(towards.length){pick=towards.sort((a,b)=>rank([ds(a),...tie(a)],[ds(b),...tie(b)]))[0];reason='approach-only';}
   else reason='out-of-reach';
  }
 }else{
  reason=!v.groups.length?'no-family':v.groups.every(g=>g.status==='available')?'already-covered':
   v.groups.some(g=>g.status==='enemy')?'blocked-or-covered':'no-displayed-step';
 }
 return {actor:me.id,mode:'N',q:q??null,group:g?.no??null,from:me.at,to:pick.spot.to,move:pick.spot.order,action:pick.action,
  samePositionAttack:all.some(x=>x.action?.type==='attack'&&x.spot.to===pick.spot.to),
  otherPositionAttack:all.some(x=>x.action?.type==='attack'&&x.spot.to!==pick.spot.to),naiveReason:reason};
}
module.exports={assign,decide};
