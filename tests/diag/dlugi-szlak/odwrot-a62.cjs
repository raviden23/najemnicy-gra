'use strict';
// Place alongside B65 tests/diag/dlugi-szlak fixtures; no outside paths.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs');
const get=k=>fs.readFileSync(path.join(__dirname,k+'.json'),'utf8');
const mode=process.argv[3]||'early';a(['early','slot','h82'].includes(mode));
let g=F.recover(get(mode==='h82'?'po-late-toll':'start'));
const go=c=>{if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),c);g=F.transition(g,c);};
if(mode!=='h82'){
 const b65=JSON.parse(get('rozkazy')),ix=b65.findIndex(c=>c.type==='accept'&&c.offerId==='second-ford');
 const before=b65.findIndex((c,i)=>i>ix&&c.type==='begin');a(before>ix);
 for(const c of b65.slice(0,before))go(c);
 a.equal(g.campaign.hour,71);
}
for(const c of JSON.parse(get(mode+'-rozkazy'))){
 if(mode==='early'&&c.type==='retreat'&&g.battle?.offerId==='second-ford'){
  a.equal(g.battle.round,7);a.equal(g.battle.step,45);
  a.deepEqual(['lena','ira','olin'].map(id=>A.unit(g.battle,id).hp),[3,8,0]);
 }
 go(c);
}
const c=g.campaign,e=c.completed.at(-1),summary=[e.offerId,e.progress.done,e.progress.total,c.hour,c.gold,c.rations];
a.deepEqual(summary,{early:['late-toll',1,2,82,16,18],slot:['late-toll',2,2,82,30,19],h82:['southern-ford',3,3,95,54,19]}[mode]);
console.log(JSON.stringify({summary,result:e}));
