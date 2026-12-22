'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||process.cwd());
const F=require(root+'/app/flow.cjs'),B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs');
const read=x=>fs.readFileSync(path.join(__dirname,x),'utf8').trim();
let g=F.recover(read('start.json'));
for(const cmd of require('./rozkazy.json')){
 if(g.battle?.side==='enemy')a.deepEqual(cmd,A.choose(g.battle));
 g=F.transition(g,cmd);
}
const final=require('../../version10.cjs').save10(B.exportSave(g.campaign));a.equal(final,read('po-late-toll.json'));
console.log(JSON.stringify({hour:g.campaign.hour,battles:g.campaign.completed.map(r=>[r.offerId,r.progress.done,r.progress.total]),gold:g.campaign.gold,rations:g.campaign.rations}));
