'use strict';
const path=require('node:path'),root=path.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs'),F=require(root+'/app/flow.cjs'),X=require(root+'/battle/field.cjs'),a=require('node:assert').strict;
function run(seed,offerId,id,approach){
 let g=F.open(B.create({name:'Pod innym dachem',seed,stewardship:true}));
 const act=cmd=>{g=F.transition(g,cmd);};
 act({type:'hire',id});act({type:'accept',offerId});act({type:'tick',hours:g.campaign.travel.duration});act({type:'begin'});
 let rescues=0,steps=0;
 while(g.battle){
  const b=g.battle;a(++steps<200);
  if(b.side==='enemy'){act(A.choose(b));continue;}
  const foes=X.standing(b,'enemy'),d=X.dist;
  const score=c=>{
   const u=A.unit(b,c.actor),v=A.unit(b,c.target);
   if(c.type==='rescue')return 2600;
   if(c.type==='attack')return 1450-v.hp;
   if(c.to&&foes.length&&approach)return 650-Math.min(...foes.map(v=>d(c.to,v.at)))*32+(foes.some(v=>X.reach(u,c.to,v.at))?200:0);
   return c.type==='guard'?350:-900;
  };
  const cmd=A.legal(b).map((c,i)=>[c,score(c),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0];
  if(cmd.type==='rescue')rescues++;
  act(cmd);
 }
 const e=g.campaign.completed.at(-1),c=g.campaign;
 const medics=e.units.filter(u=>u.marks.includes('rescued')&&!u.dead);
 const staff=medics.filter(u=>!u.injury);
 const pair=staff.some(u=>e.units.some(v=>!v.dead&&v.id!==u.id&&(v.injury||v.hp<10)));
 return {rescue:+!!rescues,proof:+!!medics.length,ready:+!!staff.length,pair:+pair,alive:+e.units.every(u=>!u.dead),full:+(e.progress.done===3)};
}
for(const offer of ['first-ford','southern-ford'])for(const who of ['ira','dobek'])for(const move of [true,false]){
 const totals={offer,who,move,n:48};
 for(let seed=1;seed<=totals.n;seed++){
  const r=run(seed,offer,who,move); for(const [k,v]of Object.entries(r))totals[k]=(totals[k]||0)+v;
 }
 console.log(JSON.stringify(totals));
}
