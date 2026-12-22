'use strict';
const fs=require('node:fs'),rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const at=(r,job,stage)=>r.records.find(x=>x.job===job&&x.stage===stage),total=(r,k)=>r.reduce((s,x)=>s+k(x),0);
const hp=r=>total(r.roster,x=>x.hp);
for(const job of ['first-ford','southern-ford']){
 const group=rows.filter(x=>x.initial===job);
 const by=Object.fromEntries(['fight','escort'].map(p=>[p,Object.fromEntries(group.filter(x=>x.policy===p).map(x=>[x.seed,x]))]));
 const pairs=Object.keys(by.fight).filter(k=>by.escort[k]).map(k=>[by.fight[k],by.escort[k]]);
 for(const p of ['fight','escort']){
  const mine=Object.values(by[p]),opening=mine.map(r=>at(r,job,'after')).filter(Boolean),
        following=mine.map(r=>at(r,'second-ford','after')).filter(Boolean);
  const metrics=r=>({n:r.length,outcomes:[0,1,2,3].map(x=>r.filter(v=>v.report.progress.done===x).length),groups:total(r,x=>x.report.progress.done),alive:total(r,x=>x.roster.length),hp:total(r,hp),repair:total(r,x=>x.armorCost),wounds:total(r,x=>x.roster.filter(u=>u.injury).length),hours:total(r,x=>x.hour),gold:total(r,x=>x.gold)});
  console.log(JSON.stringify({job,p,first:metrics(opening),second:metrics(following),blocked:mine.reduce((t,r)=>{if(r.blocked)t[r.blocked.code]=(t[r.blocked.code]||0)+1;return t;},{}),
   retreats:opening.filter(r=>r.report.outcome==='retreat').length,rescues:total(mine,r=>r.orders.filter(c=>c.type==='rescue'&&c.job===job).length)}));
 }
 const tri=n=>[n.filter(x=>x<0).length,n.filter(x=>x===0).length,n.filter(x=>x>0).length];
 const paired=pairs.map(z=>z.map(m=>at(m,job,'after'))).filter(z=>z.every(Boolean));
 const sec=pairs.map(z=>z.map(m=>at(m,'second-ford','after'))).filter(z=>z.every(Boolean));
 const retained=paired.filter(z=>z.every(x=>x.roster.length===3));
 console.log(JSON.stringify({job,pairs:paired.length,groupsDelta:tri(paired.map(([a,z])=>z.report.progress.done-a.report.progress.done)),aliveDelta:tri(paired.map(([a,z])=>z.roster.length-a.roster.length)),
  allThreeBoth:retained.length,repairDeltaOnAllThree:tri(retained.map(([a,z])=>z.armorCost-a.armorCost)),hpDeltaOnAllThree:tri(retained.map(([a,z])=>hp(z)-hp(a))),bothSecond:sec.length,secondGroupsDelta:tri(sec.map(([a,z])=>z.report.progress.done-a.report.progress.done)),
  tradeoffSeeds:pairs.filter(([a,z])=>{const x=at(a,job,'after'),y=at(z,job,'after'),u=at(a,'second-ford','after'),v=at(z,'second-ford','after');return x&&y&&u&&v&&(y.report.progress.done<x.report.progress.done&&v.report.progress.done>u.report.progress.done);}).map(x=>x[0].seed)}));
}
