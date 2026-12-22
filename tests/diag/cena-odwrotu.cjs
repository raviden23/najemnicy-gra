'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'), A=require(root+'/battle/core.cjs'), B=require(root+'/campaign/core.cjs'), F=require(root+'/app/flow.cjs');
const h=require('../fixtures/przed-odwrotem.json');
const stripped=c=>Object.fromEntries(Object.entries(c).filter(([k])=>['type','id','actor','target','to','offerId','trace','parcel','hours','slot','paused'].includes(k)));
function replay(s,orders){
 let g=F.recover(s);
 for(const cmd of orders.map(stripped)){
   if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),cmd);
   g=F.transition(g,cmd);
 }
 return g;
}
function cases(){
 const run=h.d3.history.slice(h.d3.history.findIndex(c=>c.type==='begin')), r=h.s501.history.slice(h.s501.history.findIndex(c=>c.type==='begin'));
 const d3=h.d3.start, ira=h.s501.start;
 const firstCls=(i,key,save,orders)=>({i,key,save,orders});
 const relief=[{type:'closeReport'},{type:'accept',offerId:'relief-2'},{type:'begin'}];
 return [
  firstCls(0,'start',d3,run.slice(0,1)),
  firstCls(1,'jedna',d3,run),
  firstCls(2,'dwie',ira,r),
  firstCls(3,'pakunek',h.mill.save,h.mill.orders),
  firstCls(4,'pomoc',h.relief[1].save,relief),
  firstCls(5,'powalony',h.down.save,h.down.orders),
 ];
}
function check(g){
 const before=JSON.stringify(g), actual=F.transition(g,{type:'retreat'}), report=actual.campaign.completed.at(-1);
 const noSeed=Object.defineProperty({...g.battle},'seed',{enumerable:true,get(){throw Error('NO_COMBAT_SEED');}});
 const rng=Math.random;let q,lines;
 try{
  Math.random=()=>{throw Error('NO_DRAW');};
  q=B.retreatSettlement(g.campaign,A.retreatResult(noSeed));
  lines=F.retreatLines({...g,battle:noSeed});
 }finally{Math.random=rng;}
 a.equal(JSON.stringify(g),before);
 a.deepEqual(A.retreatResult(noSeed),A.result(A.dispatch(g.battle,{type:'retreat'})));
 a.equal(q.cash,actual.campaign.gold-g.campaign.gold+report.upkeep.gold);
 a.equal(q.punctual,report.punctual);
 a.equal(q.debtPaid,report.debtPaid);
 a.equal(q.payout,report.payout);
 for(const l of q.retained)a.equal(l.itemId==='rations'?report.loot.find(x=>x.itemId==='rations').qty:actual.campaign.cargo[l.itemId]-g.campaign.cargo[l.itemId],l.qty);
 a.equal(q.retained.some(x=>x.itemId==='salvage'),actual.campaign.cargo.salvage>g.campaign.cargo.salvage);
 return {lines,q,progress:report.progress,left:A.preview(g.battle,{type:'retreat'}).left};
}
function historical(delay, money){
 let g=F.open(B.create({name:'Stara próba',seed:246013,settlement:'legacy'})),orders=[];
 const send=c=>{orders.push(c);g=F.transition(g,c);while(g.battle?.side==='enemy'){const ai=A.choose(g.battle);orders.push(ai);g=F.transition(g,ai);}};
 const opening=()=>{
  send(A.legal(g.battle).find(c=>c.type==='move'&&c.to==='D3'));
  while(g.battle?.round===1)send(A.legal(g.battle).find(c=>c.type==='guard'));
  a.equal(g.battle.progress.done,1);
 };
 send({type:'hire',id:'ira'});send({type:'accept',offerId:'first-ford'});send({type:'tick',hours:6});send({type:'begin'});
 opening();send({type:'retreat'});send({type:'closeReport'});
 for(let i=0;i<delay;i++)send({type:'waitHour'});
 send({type:'accept',offerId:'second-ford'});
 // The zero-cash sensitivity control is not a recorded game history. Only treasury
 // is varied before a legal begin; the clock, active wages, battle and result are real.
 if(money===0)g={...g,campaign:{...g.campaign,gold:money}};
 send({type:'begin'});opening();
 return {...check(g),orders,before:{hour:g.campaign.hour,gold:g.campaign.gold,arrears:g.campaign.arrears}};
}
if(require.main===module){
 for(const s of cases())console.log(JSON.stringify({key:s.key,...check(replay(s.save,s.orders))}));
 for(const [key,delay,money,expected] of [
  ['termin-granica',6,null,[13,0,17,0]],['godzine-po',7,null,[0,0,4,0]],
  ['placi-z-kasy',16,null,[0,0,4,6]],['potracenie',16,0,[0,4,0,0]]
 ]){
  const r=historical(delay,money);a.deepEqual([r.q.punctual,r.q.debtPaid,r.q.cash,r.q.upkeep],expected);
  console.log(JSON.stringify({key,...r}));
 }
 const {stages}=require(root+'/tests/disaster.cjs').disaster();
 const relieved=F.recover(stages[2].save).campaign.completed.at(-1);
 a.equal(relieved.outcome,'win');a(relieved.rescued);a.deepEqual(relieved.loot,[]);
 console.log(JSON.stringify({key:'pomoc-pelna-bez-lupu',payout:relieved.payout,contributedRations:relieved.contributedRations,loot:relieved.loot}));
}
module.exports={check,cases,replay,historical};

