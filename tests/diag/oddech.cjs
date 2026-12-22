'use strict';
const path=require('node:path'),root=path.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),f=require(root+'/battle/field.cjs'),C=require(root+'/battle/convoy.cjs');
const gear=require(root+'/battle/data/gear.json'),market=require(root+'/campaign/data/market.json');
const moving=c=>['move','disengage','return'].includes(c.type);
const normalMove=c=>c.type==='move';
const targetHP=(b,c)=>{const v=A.unit(b,c.target);return v.hp+v.equipment.durability;};
const movesTo=v=>v.choices.find(c=>!c.reason);
function forecast(b){
 return C.preview(b).map(v=>({family:v.no,at:v.at,step:movesTo(v)?.at??null,reasons:v.choices.filter(c=>c.reason).map(c=>[c.at,c.reason,c.foe??null])}));
}
function changedBy(b,c){
 const m={...b,units:b.units.map(v=>v.id===c.actor?{...v,at:c.to}:v)};
 return forecast(m);
}
function exposure(b,c){
 const actor=A.unit(b,c.actor);
 const ready=f.opposed(b,actor).filter(v=>v.ready&&f.reach(v,v.at,c.to)).map(v=>v.id);
 return ready;
}
function bankMove(b,legal,round,policy){
 if(b.active||policy==='rule'&&(round<2||round>5)||policy==='fixed'&&round!==2)return null;
 if(policy==='fixed'){
  const c=legal.find(c=>moving(c)&&c.actor==='miran'&&c.to==='D5');
  return c?{c,moved:'fixed',before:forecast(b),after:changedBy(b,c),exposed:exposure(b,c)}:null;
 }
 const before=forecast(b);
 if(!before.some(x=>!x.step))return null;
 const can=legal.filter(moving).map(c=>{
  const after=changedBy(b,c);
  const newRoutes=after.filter(x=>x.step&&!before.find(y=>y.family===x.family)?.step);
  const lost=before.filter(x=>x.step&&!after.find(y=>y.family===x.family)?.step);
  const exposed=exposure(b,c),dist=f.dist(A.unit(b,c.actor).at,c.to);
  return {c,moved:'rule',before,after,newRoutes,lost,exposed,dist};
 });
 return can.filter(x=>x.newRoutes.length&&!x.lost.length).sort((a,b)=>a.dist-b.dist||a.exposed.length-b.exposed.length)[0]||null;
}
function records(s,job,stage){
 const c=s.campaign,u=Object.values(c.roster).filter(v=>!v.dead);
 const hour=c.hour??c.time?.hours??c.now;
 return {job,stage,hour,gold:c.gold,crew:u.map(v=>[v.id,v.hp,v.equipment.armorId,v.equipment.durability,v.injury]),
  repair:u.reduce((n,v)=>n+(gear.armors[v.equipment.armorId].durability-v.equipment.durability)*market.repairPerPoint,0),
  report:stage==='after'?c.completed.at(-1):null};
}
function fallback(b,opening){
 const actor=A.actors(b)[0],choices=A.legal(b).filter(c=>c.actor===actor.id);
 let c;
 if(!b.active&&b.round===1)c=choices.find(c=>normalMove(c)&&c.to===(actor.id==='lena'?'C4':opening));
 c??=choices.filter(c=>c.type==='attack').sort((a,z)=>targetHP(b,a)-targetHP(b,z))[0];
 if(!c&&!b.active&&b.round>1)c=choices.filter(c=>normalMove(c)&&f.opposed(b,actor).some(v=>f.reach(actor,c.to,v.at))).sort((a,z)=>f.dist('D3',a.to)-f.dist('D3',z.to))[0];
 return c??choices.find(c=>c.type==='guard');
}
function same(a,b){return a?.type===b?.type&&a?.actor===b?.actor&&a?.to===b?.to&&a?.target===b?.target&&a?.trace===b?.trace;}
function play(seed,policy,initial='first-ford'){
 let s=F.open(B.create({name:'Próba wsparcia',seed})),history=[],state=[],decision=null,blocked=null;
 const go=c=>{
  s=F.transition(s,c);
  while(s.battle?.side==='enemy')s=F.transition(s,A.choose(s.battle));
 };
 go({type:'hire',id:'ira'});
 for(const job of [initial,'second-ford']){
  try{
   if(s.campaign.report)go({type:'closeReport'});
   go({type:'accept',offerId:job});
   if(s.campaign.travel)go({type:'tick',hours:s.campaign.travel.duration});
   go({type:'begin'});
  }catch(e){blocked={job,code:e.code||null,message:e.message};break;}
  state.push(records(s,job,'entry'));
  function order(c){
   if(!c)throw Error('missing legal action');
   history.push({job,round:s.battle.round,...c,...(c.target?{aim:A.unit(s.battle,c.target)?.at}:{})});
   go(c);
  }
  order({type:'move',actor:'ira',to:'D3'});order({type:'guard',actor:'ira'});
  while(s.battle){
   const b=s.battle,legal=A.legal(b),p=job===initial?policy:'base',opening=p==='d5'?'D5':'C5';
   const defaultOrder=fallback(b,opening);
   let cmd=defaultOrder;
   if((p==='fixed'||p==='rule')&&!decision){
    const change=bankMove(b,legal,b.round,p);
    if(change){
      const {c,...evidence}=change;
      const actor=A.unit(b,c.actor),first=legal.filter(q=>q.actor===c.actor);
      decision={round:b.round,step:b.step,positions:b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.ready]),order:c,original:defaultOrder,changed:!same(c,defaultOrder),cost:c.type==='disengage'?'kończy czynność':'ruch zostawia czynność',actorHadAttack:first.some(x=>x.type==='attack'),...evidence};
      cmd=c;
    }
   }
   order(cmd);
  }
  state.push(records(s,job,'after'));
 }
 return {seed,initial,policy,state,decision,blocked,history};
}
if(require.main===module){
 const first=Number(process.argv[3]),count=Number(process.argv[4]);
 const kind=process.argv[5]||'first-ford';
 if(!Number.isInteger(first)||!Number.isInteger(count)||count<1||count>1000||!['first-ford','southern-ford'].includes(kind))throw Error('node oddech.cjs SOURCE SEED COUNT [first-ford|southern-ford]');
 for(let seed=first;seed<first+count;seed++)for(const p of ['base','d5','fixed','rule'])console.log(JSON.stringify(play(seed,p,kind)));
}
module.exports={play};
