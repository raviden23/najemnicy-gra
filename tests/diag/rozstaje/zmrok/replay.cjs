'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),R=require(root+'/battle/reply.cjs');
const eq=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b);
function run(g,orders,explicit){
 const log=[];let last,stop,attack;
 for(const c of orders){
  const b=g.battle;
  try{
   if(b){
    a(A.legal(b).some(x=>eq(x,c)));
    if(b.side==='enemy')a.deepEqual(A.choose(b),c);
    if(c.type==='attack'&&b.side==='player'){
      attack={round:b.round,step:b.step,c,preview:R.attackLine(b,c),odds:A.preview(b,c).odds,
       branches:A.attackBranches(b,c).map(({hit,b})=>({hit,outcome:b.outcome,progress:b.progress,clear:b.convoy?.clear??null,answer:b.side==='enemy'&&!b.outcome?A.choose(b):null}))};
    }
   }
   g=F.transition(g,c);log.push(c);
   if(b&&!g.battle){last=A.dispatch(b,c);break;}
   if(!explicit)while(g.battle?.side==='enemy'){const e=g.battle,o=A.choose(e);g=F.transition(g,o);log.push(o);if(!g.battle){last=A.dispatch(e,o);break;}}
   if(last)break;
  }catch(e){if(explicit)throw e;stop={cmd:c,round:b?.round,step:b?.step,why:e.code??String(e),legal:b&&A.legal(b)};break;}
 }
 return {log,stop,attack,last:last&&{cmd:log.at(-1),round:last.round,feed:last.feed.slice(-12),outcome:last.outcome,progress:last.progress,clear:last.convoy?.clear},result:last&&g.campaign.completed.at(-1),save:last&&B.exportSave(g.campaign)};
}
const D7=run(F.recover(fs.readFileSync(__dirname+'/D7-pre.json','utf8')),require('./D7-rozkazy.json'),true);
a.equal(D7.result.hour,66);a.equal(D7.result.progress.done,3);a.equal(D7.result.payout,22);a.equal(D7.result.fordSummary.enemyCleared,false);
const old=require('./521-archiwum.json');
const s=run(F.open(B.create({name:'Kontrola A13',seed:521})),old.orders.map(o=>o.cmd),false);
console.log(JSON.stringify({D7,case521:s,older521:{pre:old.pre,clear:old.clear,result:old.row}},null,2));
