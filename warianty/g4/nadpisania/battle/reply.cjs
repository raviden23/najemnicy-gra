'use strict';
const A=require('./core.cjs');
const screen=require('./ford-screen.cjs');
// Computes one actual AI activation on legal, deterministic hypothetical
// actions. Never dispatch an attack, including the enemy's attack.
function reply(b,cmd){
 if(b.side!=='player'||b.outcome)return null;
 const guards=(p,id)=>A.legal(p).find(c=>c.type==='guard'&&c.actor===id);
 let own=cmd;
 if(!own||!['guard','move','disengage','return','pasteMove'].includes(own.type))return null;
 let state=A.dispatch(b,own);
 if(['move','return','pasteMove'].includes(own.type)){
  const end=guards(state,own.actor);if(!end)return null;
  state=A.dispatch(state,end);
 }
 return enemyReply(state);
}
function enemyReply(state,describeTask=false){
 if(state.side!=='enemy'||state.outcome)return null;
 const first=A.choose(state);
 if(first.type==='attack')return {first,attack:first};
 if(first.type==='move'||first.type==='return'){
  const next=A.dispatch(state,first);
  if(next.side==='enemy'&&!next.outcome){
   const attack=A.choose(next);
   if(attack.type==='attack')return {first,attack};
   if(describeTask&&attack.actor===first.actor&&['pickup','deliver','handoff','relay','rescue','guard'].includes(attack.type)){
    return {first,attack:null,follow:attack};
   }
  }
 }
 return {first,attack:null};
}
function g4Prefix(c){
 return screen.say(c?.type==='disengage'?'ifBreak':c?.type==='return'?'ifReturn':c?.to?'ifMove':'ifGuard');
}
function g4Reply(b,r){
 if(!r||r.kind==='quiet')return screen.say('enemyQuiet');
 if(r.kind==='end')return screen.say('afterEnd');
 if(r.kind==='round')return screen.say('afterNext');
 const {first,attack,follow}=r;
 const name=A.unit(b,first.actor)?.name;
 const target=attack&&screen.accusative(A.unit(b,attack.target)?.name);
 if(attack)return screen.say(first.to?'enemyMoveAttack':'enemyAttack',{name,to:first.to,target});
 if(first.to)return screen.say('enemyMove',{name,to:first.to});
 if((follow||first).type==='rescue')return screen.say('enemyRescue',{name,target:A.unit(b,(follow||first).target)?.name});
 return screen.say(first.type==='guard'?'enemyGuard':'enemyDoesNotAttack',{name});
}
function line(b,cmd){
 const r=reply(b,cmd);if(!r)return '';
 if(b.convoy?.moving)return {prefix:g4Prefix(cmd),body:g4Reply(b,r)};
 const name=id=>A.unit(b,id)?.name;
 const prefix=cmd.type==='return'?'Po powrocie i osłonie':['move','pasteMove'].includes(cmd.type)?'Po ruchu i osłonie':cmd.type==='disengage'?'Po odejściu':'Po osłonie bez ruchu';
 const act=r.attack?(r.first.to?'→ '+r.first.to+', potem atak → ':'atak → ')+name(r.attack.target):
   r.first.type==='guard'?'osłona':r.first.to?'→ '+r.first.to+' bez ataku':r.first.type==='rescue'?'podejmie ratunek':'nie atakuje w najbliższej odpowiedzi';
 return {prefix,body:name(r.first.actor)+' · '+act};
}
// The automatic walk is already resolved in the conditional state. It
// can finish at dusk short of the target. Never infer it from an empty board.
function endOf(state){
 const r={kind:'end'};
 if(state.convoy&&state.missionId==='ford')r.families=state.progress.done+'/'+state.progress.total;
 return r;
}
function attackReply(b,c,describeEnd=false){
 if(b.side!=='player'||b.outcome)return [];
 return A.attackBranches(b,c).map(({hit,b:state})=>{
  if(state.outcome)return describeEnd?{hit,...endOf(state)}:{hit,kind:'end'};
  if(state.round!==b.round)return {hit,kind:'round'};
  const r=enemyReply(state);
  return r?{hit,kind:'enemy',...r}:{hit,kind:'quiet'};
 });
}
const hitNames={full:'Pełne',graze:'muśnięcie',miss:'pudło'};
function responseText(b,r){
 if(b.convoy?.moving)return g4Reply(b,r);
 const name=id=>A.unit(b,id)?.name;
 if(r.kind==='end')return r.families?require('./pl.json').endWithFamilies.replace('{n}',r.families):'koniec starcia';
 if(r.kind==='round')return 'następna runda';
 if(r.kind==='quiet')return 'bez odpowiedzi';
 const {first:c,attack}=r;
 if(attack&&c.type==='attack')return name(c.actor)+' · atak → '+name(attack.target);
 if(c.to){
  const way=c.type==='return'?'wraca na ':c.type==='disengage'?'odchodzi na ':'idzie na ';
  const follow=r.follow;
  const next=follow&&{pickup:'podnosi pakunek',deliver:'oddaje pakunek',handoff:'podaje',relay:'podaje',rescue:'ratuje',guard:'osłania się'}[follow.type];
  return name(c.actor)+' '+way+c.to+(attack?', atak → '+name(attack.target):
    next?', '+next+(follow.target?' → '+name(follow.target):''):'');
 }
 const label={guard:'osłona',rescue:'ratunek',pickup:'podnosi',handoff:'podaje',relay:'podaje',deliver:'dostarcza',relieve:'zmienia wartę'}[c.type];
 return name(c.actor)+' · '+(label||'bez ataku')+(c.target?' → '+name(c.target):'');
}
function attackLine(b,c){
 const rs=attackReply(b,c,true),groups=new Map();
 for(const r of rs){
  const key=responseText(b,r);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r.hit);
 }
 const lines=[...groups].map(([key,hits])=>{
  if(b.convoy?.moving)return (hits.length===rs.length?screen.say('afterAll'):hits.map((x,i)=>{const label=screen.say(({full:'afterFull',graze:'afterGraze',miss:'afterMiss'})[x]);return i?label[0].toLowerCase()+label.slice(1):label;}).join(' lub '))+': '+key;
  const label=hits.length===rs.length?'Każdy wynik':hits.map(x=>hitNames[x]).join(' + ');
  return label[0].toUpperCase()+label.slice(1)+': '+key;
 });
 return {prefix:'Po ataku',body:lines.join('\n'),attack:true};
}
// Only the first enemy response to a resolved, non-random order. Never infer
// the whole enemy turn, and do not read the roll or the seed.
function afterWork(b,c){
 const prefix={pickup:'Po podniesieniu',relay:'Po podaniu',handoff:'Po podaniu',deliver:'Po oddaniu',rescue:'Po ratunku'}[c.type];
 if(!prefix||b.side!=='player'||b.outcome)return '';
 const clean=Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
 const state=A.dispatch(clean,c);
 const reply=state.outcome?endOf(state):state.round!==b.round?{kind:'round'}:enemyReply(state,true)||{kind:'quiet'};
 return (b.convoy?.moving&&c.type==='rescue'?screen.say('afterRescue'):prefix)+': '+responseText(b,reply);
}

// The two questions are different: who COULD connect from the resulting
// geometry, and which ONE response the AI actually chooses. Both see the
// new trail; neither forecasts an attack roll or a second activation.
function exposure(b,c){
 if(!b.parcels.length||b.side!=='player'||b.outcome||!c||!['move','pasteMove','disengage','return'].includes(c.type))return null;
 const clean=Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
 let state=A.dispatch(clean,c);
 if(c.type!=='disengage'){
  const guard=A.legal(state).find(x=>x.type==='guard'&&x.actor===c.actor);
  if(!guard)return null;
  state=A.dispatch(state,guard);
 }
 const prefix=c.type==='return'?'Po powrocie i osłonie':c.type==='disengage'?'Po odejściu':'Po ruchu i osłonie';
 const end=state.outcome?endOf(state):state.round!==b.round?{kind:'round'}:state.side!=='enemy'?{kind:'quiet'}:null;
 const ids=new Map();
 if(!end){
  // Legal next-side orders include disengages, which end the activation,
  // and one-use returns, which leave an action. Never count an actor twice.
  const f=require('./field.cjs');
  for(const x of A.legal(state)){
   if(x.type==='attack'&&x.target===c.actor)ids.set(x.actor,'direct');
   else if(['move','pasteMove','return'].includes(x.type)&&!ids.has(x.actor)&&f.reach(A.unit(state,x.actor),x.to,c.to))
    ids.set(x.actor,x.type==='return'?'trace':'move');
  }
 }
 const answer=end||enemyReply(state,true);
 const sources=[...ids].map(([id,how])=>{
  const {name,at}=A.unit(state,id);
  return {id,how,name,at};
 });
 const names=sources.map(s=>s.name).join(', ');
 const reach=end?'':c.to+' · '+(!names?'Poza zasięgiem gotowych.':names.length>27?'W zasięgu: '+sources.length+' wrogów.':'Mogą dosięgnąć: '+names);
 const detail=sources.map(s=>s.name+' '+s.at+(s.how==='direct'?' bez ruchu':s.how==='trace'?' po śladzie':' po ruchu')).join('; ');
 return {prefix,body:responseText(b,answer),reach,detail,sources};
}
module.exports={reply,line,exposure,attackReply,attackLine,afterWork,g4Prefix};
