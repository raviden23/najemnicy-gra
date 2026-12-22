'use strict';
const path=require('node:path'), root=path.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'), F=require(root+'/app/flow.cjs'), A=require(root+'/battle/core.cjs'), field=require(root+'/battle/field.cjs'), convoy=require(root+'/battle/convoy.cjs');
const gear=require(root+'/battle/data/gear.json'), market=require(root+'/campaign/data/market.json');
const {score}=require('./reakcja.cjs');
const ordinary=c=>['move','disengage','return'].includes(c.type);
const move=c=>c.type==='move';
const weaponTarget=(b,c)=>{const t=A.unit(b,c.target);return t.hp+t.equipment.durability;};
function readyThreats(b,u,at=u.at){
 return field.opposed(b,u).filter(v=>v.ready&&field.reach(v,v.at,at)).map(v=>v.id);
}
function danger(b){
 const living=field.standing(b,'player');
 const exposed=living.filter(u=>u.hp<=4&&readyThreats(b,u).length>0).map(u=>u.id);
 const rescued=b.units.filter(u=>u.side==='player'&&u.saved).map(u=>u.id);
 return {exposed,rescued};
}
function safeChoice(b){
 const list=A.legal(b);
 const rescue=list.find(c=>c.type==='rescue');
 if(rescue)return {command:rescue,why:'Wyprowadza powalonego, zamiast tracić człowieka po wyniku.'};
 const {exposed,rescued}=danger(b);
 const planned=b.progress.done>0&&exposed.length>0||rescued.length>0||exposed.length>=2;
 if(planned&&list.some(c=>c.type==='retreat'))return {command:{type:'retreat'},why:'Bankuje przeprawione grupy, gdy gotowy wróg dosięga rannego lub człowiek został już wyniesiony.',exposed,rescued};
 let best=-Infinity,command=null;
 for(const c of list){
  if(c.type==='retreat')continue;
  let value=score(b,c,false,false,false,false,false,false,true,true);
  if(ordinary(c)){
   const u=A.unit(b,c.actor),open=readyThreats(b,u,c.to);
   if(open.length&&u.hp<=4)value-=18;
  }
  if(value>best){best=value;command=c;}
 }
 return {command,why:'Pierwszeństwo umożliwienia kolejnego kroku rodziny i ochrony narażonego rannego.'};
}
function snap(s,job,stage){
 const c=s.campaign,roster=Object.values(c.roster).filter(u=>!u.dead);
 return {job,stage,hour:c.hour??c.time?.hours??c.now,gold:c.gold,roster:roster.map(u=>({id:u.id,hp:u.hp,armor:u.equipment.armorId,points:u.equipment.durability,injury:u.injury})),
 armorCost:roster.reduce((n,u)=>n+(gear.armors[u.equipment.armorId].durability-u.equipment.durability)*market.repairPerPoint,0),
 report:stage==='after'?c.completed.at(-1):undefined};
}
function play(seed,initial,policy){
 let s=F.open(B.create({name:'Próba wsparcia',seed})),records=[],orders=[],blocked=null, decision=null;
 const send=c=>{s=F.transition(s,c);while(s.battle?.side==='enemy')s=F.transition(s,A.choose(s.battle));};
 send({type:'hire',id:'ira'});
 for(const job of [initial,'second-ford']){
  const approach=job===initial?policy:'fight';
  if(job===initial&&orders.length>0)throw Error('Nieoczekiwany stan otwarcia.');
  try{
   if(s.campaign.report)send({type:'closeReport'});
   send({type:'accept',offerId:job});
   if(s.campaign.travel)send({type:'tick',hours:s.campaign.travel.duration});
   send({type:'begin'});
  }catch(e){blocked={job,code:e.code||null,message:e.message};break;}
  records.push(snap(s,job,'entry'));
  function playOrder(c){
   const b=s.battle;
   if(!c)throw Error('Brak legalnego rozkazu.');
   orders.push({job,round:b.round,...c,...(c.target?{aim:A.unit(b,c.target)?.at}:{})});
   send(c);
  }
  if(approach==='escort'){
   for(const [actor,to] of [['ira','D3'],['lena','C4'],['miran','D5']]){
    const opts=A.legal(s.battle);
    const step=opts.find(c=>c.actor===actor&&c.to===to&&move(c));
    if(step)playOrder(step);
    const hold=A.legal(s.battle).find(c=>c.actor===actor&&c.type==='guard');
    if(hold)playOrder(hold);
   }
  }else{
   playOrder({type:'move',actor:'ira',to:'D3'});playOrder({type:'guard',actor:'ira'});
  }
  while(s.battle){
   const b=s.battle;
   if(approach==='escort'){
    const choice=safeChoice(b),c=choice.command;
    if((c?.type==='retreat'||c?.type==='rescue')&&!decision)decision={round:b.round,done:b.progress.done,...choice,legal:A.legal(b).length,party:b.units.filter(u=>u.side==='player').map(u=>[u.id,u.hp,u.equipment.durability,u.at]),choices:convoy.preview(b)};
    playOrder(c);continue;
   }
   const u=A.actors(b)[0],list=A.legal(b).filter(c=>c.actor===u.id);
   let c;
   if(!b.active&&b.round===1)c=list.find(c=>move(c)&&c.to===(u.id==='lena'?'C4':'C5'));
   c??=list.filter(c=>c.type==='attack').sort((x,y)=>weaponTarget(b,x)-weaponTarget(b,y))[0];
   if(!c&&!b.active&&b.round>1)c=list.filter(c=>move(c)&&field.opposed(b,u).some(v=>field.reach(u,c.to,v.at))).sort((x,y)=>field.dist('D3',x.to)-field.dist('D3',y.to))[0];
   playOrder(c??list.find(c=>c.type==='guard'));
  }
  records.push(snap(s,job,'after'));
 }
 return {seed,initial,policy,records,blocked,decision,orders};
}
if(require.main===module){
 const [start,count]=process.argv.slice(3).map(Number);
 if(!Number.isInteger(start)||!Number.isInteger(count)||count<1)throw Error('Usage: node wybor.cjs SOURCE FIRST_SEED COUNT');
 for(const job of ['first-ford','southern-ford'])for(let i=start;i<start+count;i++)for(const policy of ['fight','escort'])console.log(JSON.stringify(play(i,job,policy)));
}
module.exports={play};
