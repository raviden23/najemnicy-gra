'use strict';
// From the example at the end of session 03a. No reading page state for orders:
// use only the recorded actions, confirm the final state by Ctrl+S.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {launch,cp}=require('./rider.cjs'),F=require('../app/flow.cjs'),A=require('../battle/core.cjs'),B=require('../campaign/core.cjs');
const {route}=require('./after-first.cjs');
async function play(mode,dir){
 const replay=route({mode}),file=path.join(dir,'Plan-Dobka.json');
 const fromArchive=process.argv[3]&&mode!=='rescue'?process.argv[3]:null;
 if(fromArchive)assert.deepEqual(JSON.parse(fs.readFileSync(process.argv[3])),JSON.parse(replay.save));
 fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,replay.save);
 const q=await launch(dir),{p,c,wait,exists,click,shot}=q;
 let g=F.recover(replay.save),current;
 try{
  await q.load(fromArchive||file);
  for(current of replay.orders){
   const {type,id,offerId}=current, b=g.battle;
   if(b){
    if(b.side==='enemy')assert.deepEqual(A.choose(b),current);
    else {
     if(type==='return'||type==='disengage'){await wait('[data-bt-side="player"][data-bt-round="'+b.round+'"]');await shot('przed-powrotem');}
     await q.order({...current,round:b.round,aim:type==='attack'?A.unit(b,current.target).at:null});
    }
   }else if(type==='place'||type==='swap'){
    if(!await exists('[data-cp-scene=prep]'))await c('prepare');
    await c('pick-prep',id);
    if(type==='swap')await c('swap-armor',current.other);
    else await c('slot',String(current.slot));
   }else if(type==='accept'){
    if(!await exists(cp('map'))&&await exists(cp('services')))await c('services');
    await c('map');if(!await exists(cp('accept',offerId)))await c('select-offer',offerId);
    await c('accept',offerId);
   }else if(type==='begin')await q.begin();
   else assert.equal(type,'tick');
   g=F.transition(g,current);
  }
  await wait(cp('close-report'));await shot('wynik');
  assert.deepEqual(await q.save('raport'),JSON.parse(B.exportSave(g.campaign)));
  console.log(mode,replay.hour,replay.gold,replay.rations,replay.people.map(u=>u.id+':'+u.hp).join(' '));
 }catch(e){console.error(current);await shot('blad');throw e;}finally{await q.close();}
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nj-plan-dobka-'));
 console.log(dir);
 for(const mode of ['switch','support','exposed','rescue'])await play(mode,path.join(dir,mode));
})().catch(e=>{console.error(e);process.exitCode=1;});
