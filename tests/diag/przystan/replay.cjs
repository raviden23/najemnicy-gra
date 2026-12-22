'use strict';
// 0.7: compare all v10 bytes, then verify the additional delivered cargo records separately.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const read=k=>fs.readFileSync(path.join(__dirname,k+'.json'),'utf8').trim();
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const summary=[];
for(const {id,key,actual,awarded,receipt} of require('./oczekiwania.json')){
 let g=F.recover(read(key+'-pre')),settled=false,ai=0;
 const physical=[]; let rest=[];
 for(const c of JSON.parse(read(id+'-rozkazy'))){
  const before=g.battle;
  if(before?.side==='enemy'){a.deepEqual(A.choose(before),c,id+' R'+before.round+'/k'+before.step);ai++;}
  g=F.transition(g,c);
  if(before){
   const after=g.battle??A.dispatch(before,c);
   if(c.type==='deliver')for(const e of after.feed.slice(-1))if(e.type==='deliver')physical.push([e.actor,e.parcel,e.round]);
   if(!g.battle){
    const r=g.campaign.completed.at(-1),facts=[r.outcome,r.progress.done,r.progress.total,r.payout,r.debtPaid,r.hour];
    a.deepEqual(facts,receipt,id);
    rest=after.parcels.filter(x=>x.delivered==='player'&&!physical.some(y=>y[1]===x.id&&!y[0].startsWith('foe:'))).map(x=>x.id);
    a.deepEqual(rest,awarded,id);
    for(const row of r.manifest){
      const actor=physical.find(y=>y[1]===row.id)?.[0];
      const kind=actor?(actor.startsWith('foe:')?'lost':'hand'):awarded.includes(row.id)?'secured':'left';
      a.deepEqual(row,{id:row.id,disposition:kind,courier:kind==='hand'?actor:null});
    }
    a.equal(require('../../version10.cjs').save10(B.exportSave(g.campaign)),read(id+'-raport'),id);settled=true;
   }
  }
 }
 a(settled,id);a.deepEqual(physical,actual,id);a.equal(require('../../version10.cjs').save10(B.exportSave(g.campaign)),read(id+'-powrot'),id);
 summary.push({id,ai,physical,awarded:rest,receipt});
}
console.log(JSON.stringify(summary,null,2));
