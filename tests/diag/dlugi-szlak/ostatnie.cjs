'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs');
const read=x=>fs.readFileSync(p.join(__dirname,x),'utf8').trim();
for(const id of ['szybki','ulozony']){
 let g=F.recover(read('po-late-toll.json'));const orders=JSON.parse(read(id+'-rozkazy.json'));
 for(const c of orders){if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),c);g=F.transition(g,c);}
 a.equal(require('../../version10.cjs').save10(B.exportSave(g.campaign)),read(id+'-koniec.json'));console.log(id,orders.length,'h'+g.campaign.hour);
}
