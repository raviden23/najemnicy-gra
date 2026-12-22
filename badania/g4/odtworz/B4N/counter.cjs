'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {start,publicView,adapter,canon,sha}=require('./engine-n.cjs'),P=require('./policy.cjs');
const A=require('./frozen/battle/core.cjs'),C=require('./frozen/battle/convoy.cjs'),fld=require('./frozen/battle/field.cjs');
const lock=JSON.parse(fs.readFileSync('selected-naive.json'));
const read=(phase,i,k,a)=>JSON.parse(fs.readFileSync(phase+'/trace/i'+i+'-K'+k+'-'+a+'.json'));
const params=[...Array.from({length:6},(_,i)=>['holdout',i+9]),...Array.from({length:8},(_,i)=>['main',i+1])].flatMap(([p,i])=>[1,3].map(k=>[p,i,k]));
function before(t,num){
 const out=start(t.seed,t.recruit);
 let b=out.g.battle;
 for(const s of t.steps)if(s.seq<num)b=A.dispatch(b,s.cmd);
 assert.equal(b.step+1,num);
 return b;
}
const one=x=>x.filter(Boolean);
function runToAfterRound(frozen,orders,trace,side){
 const origin=frozen.round,stable=frozen;let b=stable;
 const route=[], events=[];
 for(const a of orders){
  assert(A.legal(b).some(x=>canon(x)===canon(a)),'illegal qualification');
  const q=A.dispatch(b,a);
  events.push(...q.feed.slice(b.feed.length));route.push({stage:'forced',turn:b.round,actor:a.actor,cmd:a});b=q;
 }
 while(b.round===origin&&!b.outcome){
  assert(b.step-stable.step<64);
  if(b.side==='enemy'){
   const a=A.choose(b),q=A.dispatch(b,a);
   events.push(...q.feed.slice(b.feed.length));route.push({stage:'enemy',turn:b.round,actor:a.actor,cmd:a});b=q;continue;
  }
  assert(!b.active);
  const v=publicView(b,['lena','miran',trace.recruit]);
  const chosen=P.decide(v,'K-T',trace.recruit);
  for(const a of one([chosen.move,chosen.action])){
   const q=A.dispatch(b,a);events.push(...q.feed.slice(b.feed.length));route.push({stage:'K-T',turn:b.round,actor:a.actor,cmd:a});b=q;
  }
 }
 return {side,orders,route,round:origin,end:{round:b.round,steps:b.step,outcome:b.outcome,groups:b.progress.done,
  people:b.units.filter(x=>x.side==='player').map(x=>[x.name,x.hp,x.equipment.durability,x.injury]),
  enemies:b.units.filter(x=>x.side==='enemy').map(x=>[x.name,x.hp,x.equipment.durability])}, events,
  projectedNextSteps:!b.outcome?C.preview(b).map(g=>[g.no,g.at,g.choices.find(x=>!x.reason)?.at??null]):[]};
}
function summary(b){return {round:b.round,step:b.step,battleId:b.battleId,digest:sha(canon(b)),side:b.side,active:b.active,people:b.units.map(x=>[x.id,x.name,x.at,x.hp,x.equipment.durability,x.guarding,x.injury]),q:publicFamily(b),direct:A.legal(b).filter(x=>x.type==='attack'),rescue:A.legal(b).filter(x=>x.type==='rescue')}}
function publicFamily(b){return C.preview(b).map(g=>{const x=g.choices.find(x=>!x.reason)||g.choices.find(x=>['enemy','escort'].includes(x.reason));return {no:g.no,at:g.at,q:x?.at??null,status:x?.reason??(x?'available':'absent')};});}
const sig=a=>canon([a.actor,a.move,a.action]);
let opposites=null,tradeoff=null;
for(const [p,i,k] of params){
 const t=read(p,i,k,'K-T'),u=read(p,i,k,lock.chosen);
 if(!opposites){
  const j=t.actions.findIndex((a,k)=>u.actions[k]&&sig(a)!==sig(u.actions[k]));
  if(j>=0){
   const a=t.actions[j],b=u.actions[j];
   if(a.actor===b.actor&&a.action?.type==='attack'&&b.action?.type==='guard'){
    assert.equal(a.start,b.start);
    const st=before(t,a.start),st2=before(u,b.start);
    assert.deepEqual(st,st2);
    opposites={p,i,k,t:t.id,u:u.id,act:a.n,from:summary(st),context:{K:a.view.groups,N:b.view.groups,NReason:b.naiveReason},
      options:[runToAfterRound(st,one([a.move,a.action]),t,'K-T ataque'),runToAfterRound(st,one([b.move,b.action]),t,'N osłona')]};
   }
  }
 }
 if(!tradeoff){
  const a=t.actions.find(x=>x.action?.type==='guard'&&x.necessary.length&&x.directAtGuard.length);
  if(a){
   const st=before(t,a.guardSeq);
   const v=A.unit(st,a.actor);
   const sort=(o,z)=>{
    const x=A.unit(st,o.target),y=A.unit(st,z.target);
    return fld.dist(v.at,x.at)-fld.dist(v.at,y.at)||x.at.localeCompare(y.at)||x.id.localeCompare(y.id);
   };
   const cmd=A.legal(st).filter(x=>x.type==='attack'&&x.actor===a.actor).sort(sort)[0];
   assert(cmd);
   tradeoff={p,i,k,t:t.id,act:a.n,from:summary(st),witness:a.necessary,
     options:[runToAfterRound(st,[a.action],t,'K-T osłona'),runToAfterRound(st,[cmd],t,'alternatywa atak')]};
  }
 }
 if(opposites&&tradeoff)break;
}
const pack={adapter,scope:'Kontry jakościowe, bez doliczania do próby',opposites,tradeoff};
fs.writeFileSync('contrasts.json',JSON.stringify(pack,null,2));
for(const [type,x] of Object.entries({opposites,tradeoff})){if(!x){console.log(type,'nie wystąpiła');continue;}
 console.log(type,x.p,x.i,x.k,x.act,x.from.round, x.from.direct,x.from.rescue);
 for(const a of x.options){
  console.log(a.side,a.orders,a.events.filter(e=>['familyStep','familyCross','familyWait','attack'].includes(e.type)).map(e=>[e.type,e.no??null,e.actor,e.target,e.hit,e.effect?.hp,e.effect?.armor,e.effect?.down,e.to]),a.end);
 }
}
