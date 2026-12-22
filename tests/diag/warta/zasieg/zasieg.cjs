'use strict';
// Oracle only: no roll, no forecasting AI; exact existing commands.
const assert=require('node:assert/strict');
const movers=new Set(['move','pasteMove','return','disengage']);
const keeps=new Set(['move','pasteMove','return']);
const clean=b=>Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
function oracle(A,H,state,target){
 const b=clean(state), out=[];
 const u=A.unit(b,target);
 if(b.outcome||!u?.hp||!u.at||b.side===u.side||u.saved)return out;
 const legal=A.legal(b);
 for(const actor of A.actors(b)){
  const hits=s=>A.legal(s).find(c=>c.type==='attack'&&c.actor===actor.id&&c.target===target);
  const direct=hits(b);
  if(direct)out.push({kind:'direct',actor:actor.id,to:actor.at,attack:direct});
  for(const order of legal.filter(c=>c.actor===actor.id&&movers.has(c.type))){
   const n=A.dispatch(b,order);
   if(n.outcome||n.round!==b.round||n.side!==b.side||n.active!==actor.id)continue;
   const attack=hits(n);
   if(attack)out.push({kind:order.type,actor:actor.id,to:order.to,order,attack});
  }
 }
 return out;
}
function after(A,H,state,cmd){
 assert(movers.has(cmd.type)||cmd.type==='guard');
 const b=clean(state), moved=A.dispatch(b,cmd);
 let ended=moved;
 if(keeps.has(cmd.type)&&moved.active===cmd.actor){
  const guard=A.legal(moved).find(c=>c.type==='guard'&&c.actor===cmd.actor);
  assert(guard);ended=A.dispatch(moved,guard);
 }
 const terminal=ended.outcome?'koniec':ended.round!==b.round?'runda':ended.side===b.side?'cisza':'odpowiedź';
 // No opponent activation has run. If no immediate enemy response, a frozen
 // projection from moved is still a geometry question, not turn prediction.
 const frame=terminal==='odpowiedź'?ended:moved;
 const staticFrame={...frame,side:b.side==='player'?'enemy':'player',active:null};
 return {terminal,at:A.unit(moved,cmd.actor).at,
  now:terminal==='odpowiedź'?oracle(A,H,ended,cmd.actor):[],
  frozen: !frame.outcome&&frame.round===b.round?oracle(A,H,staticFrame,cmd.actor):[],
  frame:staticFrame};
}
module.exports={after,oracle,movers,clean};
