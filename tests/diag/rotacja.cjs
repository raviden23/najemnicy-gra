'use strict';
// Compare ordinary preparation between real first-ford → second-ford contracts.
// Fixed policies, no retries, no rerolls. All transactions use the game bridge.
const path=require('node:path'),root=path.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),field=require(root+'/battle/field.cjs');
const act=require('../pozycje.cjs')(root),assert=require('node:assert/strict');
function follow(first,rule){
 let g=F.recover(B.exportSave(first)),steps=[];
 const send=o=>{
   const r=g.battle?.round;
   steps.push([r||0,o.actor||o.id||'',o.type,o.to||o.target||'']);g=F.transition(g,o);
   while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));
 };
 const c=()=>g.campaign;
 const count=()=>B.living(c()).length;
 const hp=id=>c().roster[id].hp;
 if(count()!==3)return {skipped:'understaffed',alive:count()};
 send({type:'closeReport'});
 const id=rule==='hurt'?hp('ira')<=4 && hp('lena')>hp('ira')?'lena':'ira':rule;
 if(id!=='ira')send({type:'place',id,slot:0});
 send({type:'accept',offerId:'second-ford'});
 assert(!c().travel);
 send({type:'begin'});
 send({type:'move',actor:id,to:'D3'});send({type:'guard',actor:id});
 for(let n=0;g.battle;n++){
   assert(n<100);
   const b=g.battle,u=A.actors(b)[0],opts=A.legal(b).filter(x=>x.actor===u.id);
   const targetScore=m=>{const v=A.unit(b,m.target);return v.hp+v.equipment.durability;};
   let cmd;
   if(!b.active&&b.round===1)cmd=opts.find(x=>x.type==='move'&&x.to===(u.startSlot===2?'C4':'C5'));
   cmd??=opts.filter(x=>x.type==='attack').sort((a,b)=>targetScore(a)-targetScore(b))[0];
   if(!cmd&&!b.active&&b.round>1)cmd=opts.filter(x=>x.type==='move'&&field.opposed(b,u).some(t=>field.reach(u,x.to,t.at))).sort((a,b)=>field.dist(a.to,'D3')-field.dist(b.to,'D3'))[0];
   send(cmd||opts.find(x=>x.type==='guard'));
 }
 const result=c().completed.at(-1);
 assert.equal(result.offerId,'second-ford');
 assert.deepEqual(F.recover(B.exportSave(c())),g);
 return {id,done:result.progress.done,alive:count(),gold:c().gold,hour:c().hour,health:result.units.map(u=>[u.id,u.hp,u.armorLeft,u.dead]),steps};
}
function compare(seed){
 const {state}=act(seed,'first-ford','wszyscy_ruch');
 const src=state.completed.at(-1);
 const trial=Object.fromEntries(['ira','lena','miran','hurt'].map(k=>[k,follow(state,k)]));
 return {seed,first:src.progress.done,health:src.units.map(u=>[u.id,u.hp,u.armorLeft,u.dead]),...trial};
}
if(require.main===module){
 const first=Number(process.argv[3]||201),count=Number(process.argv[4]||50);
 assert(Number.isInteger(count)&&count>0&&count<=1000&&Number.isInteger(first)&&first>=0&&first+count<=2**32);
 const rows=Array.from({length:count},(_,i)=>compare(first+i));
 const summary={first,last:first+count-1,baseFull:rows.filter(x=>x.first===3).length};
 for(const k of ['ira','lena','miran','hurt']){
  const ok=rows.filter(x=>!x[k].skipped);
  summary[k]={second:ok.length,full:ok.filter(x=>x[k].done===3).length,both:ok.filter(x=>x.first===3&&x[k].done===3).length,
   alive:ok.reduce((a,x)=>a+x[k].alive,0),gold:ok.reduce((a,x)=>a+x[k].gold,0),swapped:ok.filter(x=>x[k].id!=='ira').length,
   gains:ok.filter(x=>x[k].done>x.ira.done).length,losses:ok.filter(x=>x[k].done<x.ira.done).length};
 }
 console.log(JSON.stringify(summary));if(process.argv.includes('--orders'))for(const r of rows)console.log(JSON.stringify(r));
}
module.exports={compare,follow};

