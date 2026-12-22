'use strict';
// From signed v10 approach through a fresh v11 settlement. No edited saves.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const A=require('../../../battle/core.cjs'),B=require('../../../campaign/core.cjs'),F=require('../../../app/flow.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n+'.json'),'utf8');
function landing(id='Olin-pusto-physical',report=true){
 const spec=require('./oczekiwania.json').find(e=>e.id===id);
 let g=F.recover(read(spec.key+'-pre'));
 for(const cmd of JSON.parse(read(id+'-rozkazy'))){
   if(report&&cmd.type==='closeReport')break;
   if(g.battle?.side==='enemy')assert.deepEqual(A.choose(g.battle),cmd);
   g=F.transition(g,cmd);
 }
 const r=g.campaign.completed.at(-1);
 assert.equal(r.offerId,'first-recover');assert.ok(r.manifest);
 assert.equal(Boolean(g.campaign.report),report);return g;
}
function fixture(dir){
 fs.mkdirSync(dir,{recursive:true});
 function save(n,g){
   const raw=B.exportSave(g.campaign);
   assert.deepEqual(B.importSave(raw),g.campaign);
   fs.writeFileSync(path.join(dir,n+'.json'),raw);
 }
 const g=landing();
 save('Ostatnia-lodz',g);
 save('Tylko-Lista',landing('D5-ledger'));
 save('Tylko-Matryca',landing('D5-A65'));
 save('Przed-wyborem',landing(undefined,false));
 let x=F.transition(landing(undefined,false),{type:'boatCare',id:'olin'});
 for(let i=0;i<4;i++)x=F.transition(x,{type:'waitHour'});
 save('W-izbie',x);
 for(let i=0;i<4;i++)x=F.transition(x,{type:'waitHour'});
 save('Po-kuracji',x);
 x=F.transition(landing(undefined,false),{type:'boatTrip'});
 x=F.transition(x,{type:'tick',hours:1});x=F.transition(x,{type:'pause',paused:true});
 save('Na-rzece',x);
}
module.exports={landing,fixture};
if(require.main===module){
 if(!process.argv[2])throw Error('Podaj katalog na próbne zapisy.');
 fixture(path.resolve(process.argv[2]));
}
