'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs'),f=require(root+'/battle/field.cjs'),R=require(root+'/battle/reply.cjs');
const {prepare,snap}=require('./wartownik-start.cjs'),{score}=require(root+'/tests/diag/reakcja.cjs');
const trained=prepare(true),free=prepare(false);
const still=(g,id)=>g.campaign.roster[id]&&!g.campaign.roster[id].dead;
const people=b=>b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.ready,u.guarding,u.skills]);
const move=(b,id,to)=>A.legal(b).find(c=>c.type==='move'&&c.actor===id&&c.to===to);
const guard=(b,id)=>A.legal(b).find(c=>c.type==='guard'&&c.actor===id);
const plan=(b)=>A.legal(b).filter(c=>c.type!=='relieve').map(c=>[c,score(b,c,false,false,false,false,false,false,true,false)]).sort((a,z)=>z[1]-a[1])[0][0];
const placed=(id,slot)=>({type:'place',id,slot});
function run(initial,kind,jobs=['second-ford','road-toll']){
 let g=initial.g,orders=[...initial.orders],reports=[];
 const issue=c=>{
  if(!c)throw Error('LEGAL_COMMAND_REQUIRED');
  const b=g.battle;orders.push({ass:c,r:b?.round,s:b?.step,side:b?.side});g=F.transition(g,c);
 };
 const go=c=>{issue(c);while(g.battle?.side==='enemy')issue(A.choose(g.battle));};
 go({type:'buyRation',qty:8});
 for(const job of jobs){
  if(g.campaign.report)go({type:'closeReport'});
  if(!still(g,'lena')||!still(g,'nera')){reports.push({job,blocked:'nie ma już obu osób'});break;}
  const mode=kind.startsWith('late-')?(job==='second-ford'?'freeflank':kind.slice(5)):kind==='free-toll'&&job==='second-ford'?'freeflank':kind;
  let entry;
  try{
   const first=mode==='free-toll'?'dobek':mode.startsWith('free')?'lena':'nera',second=mode.startsWith('free')?'nera':'lena';
   go(placed(first,0));go(placed(second,1));
   if(job==='road-toll'&&kind.startsWith('late-'))go({type:'swap',kind:'armor',id:'nera',other:'dobek'});
   go({type:'accept',offerId:job});
   if(g.campaign.travel)go({type:'tick',hours:g.campaign.travel.duration});
   const save=B.exportSave(g.campaign);a.equal(B.exportSave(F.recover(save).campaign),save);
   const campaign=snap(g.campaign);go({type:'begin'});entry={campaign,seed:g.battle.seed,people:people(g.battle),save};
  }catch(e){reports.push({job,blocked:e.code??e.message});break;}
  const north=mode.startsWith('free')?'lena':'nera',partner=mode.startsWith('free')?'nera':'lena';
  const actions=[];let chosen=null,usable=null;
  if(mode==='free-toll'){
   const order=['dobek','miran','nera','lena'];
   for(let i=0;g.battle;i++){
    if(i>30)throw Error('limit A22');
    const b=g.battle;
    if(b.round>2){go({type:'retreat'});break;}
    const who=b.active||order.find(id=>guard(b,id));
    const at=who==='dobek'?'D2':who==='miran'?'D6':null;
    const c=b.round===1&&!b.active&&at?move(b,who,at):null;
    go(c??guard(b,who));
   }
   const result=g.campaign.completed.at(-1);
   reports.push({job,entry,report:result,after:snap(g.campaign),save:B.exportSave(g.campaign)});continue;
  }
  function playField(c){
   if(!g.battle||!c)return false;
   go(c);return true;
  }
  function assess(b,one='lena',other='nera'){
   const w=A.legal(b).find(c=>c.type==='relieve'&&c.actor===one&&c.target===other),stand=guard(b,one);
   if(!w||!stand)return false;
   const earlier=danger(b,stand),swapped=danger(b,w),u=A.unit(b,other),v=A.unit(b,one);
   const state={job,r:b.round,step:b.step,units:people(b),normal:stand,swap:w,onHold:earlier,onSwap:swapped,
      atRisk:u.hp<=6||u.equipment.durability===0};
   actions.push(state);
   if(!usable)usable=state;
   if(!chosen&&state.atRisk){
    const c=mode==='use'?w:stand;chosen={...state,chosen:c};
    go(c);return true;
   }
   return false;
  }
  const b=g.battle,w=job==='road-toll';
  if(mode==='freeflank'&&!w&&playField(move(g.battle,'miran','D5'))&&g.battle)playField(guard(g.battle,'miran'));
  if(playField(move(g.battle,north,w?'D2':'D3'))&&g.battle)playField(guard(g.battle,north));
  for(const hex of (w?['C2','D3']:['C4','C3'])){
   if(g.battle&&playField(move(g.battle,partner,hex)))break;
  }
  if(g.battle&&!(mode.startsWith('free')?false:assess(g.battle))&&g.battle.active===partner)playField(guard(g.battle,partner));
  if(w&&g.battle&&still(g,'miran')&&playField(move(g.battle,'miran','D6'))&&g.battle)playField(guard(g.battle,'miran'));
  for(let i=0;g.battle;i++){
   if(i>150)throw Error('limit');
   if(!chosen&&!mode.startsWith('free')&&assess(g.battle))continue;
   go(plan(g.battle));
  }
  const result=g.campaign.completed.at(-1);
  reports.push({job,entry,usable,chosen,actions,report:result,after:snap(g.campaign),save:B.exportSave(g.campaign)});
 }
 return {kind,reports,orders};
}
function danger(b,c){
 const shadow=A.dispatch(b,c);
 if(shadow.side!=='enemy'||shadow.outcome)return null;
 const n=A.choose(shadow);
 if(n.type==='attack')return n;
 if(n.type==='move'||n.type==='return'){
   const child=A.dispatch(shadow,n);return child.side==='enemy'?{approach:n,choice:A.choose(child)}:n;
 }
 return n;
}
if(require.main===module)for(const kind of ['use','hold','free','freeflank','free-toll','late-use','late-hold'])console.log(JSON.stringify(run(kind.startsWith('free')?free:trained,kind)));

module.exports={run,trained,free,people};
