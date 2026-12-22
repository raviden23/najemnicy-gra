'use strict';
// Browser integration, three continuations of the same actual post-care checkpoint.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {launch,cp}=require('./rider.cjs'),F=require('../app/flow.cjs'),A=require('../battle/core.cjs'),B=require('../campaign/core.cjs');
const {route}=require('./after-first.cjs'),{meeting}=require('./meeting.cjs');
async function run(plan,dir){
 const proof=meeting(plan),s=route({mode:'rescue',late:false}).save;
 const file=path.join(dir,'start.json');
 const q=await launch(dir),{p,wait,c,click,exists,save,shot}=q;
 fs.writeFileSync(file,s);
 let g=F.recover(s),current;
 async function map(){
  if(await exists('[data-cp-scene="map"]'))return;
  if(!await exists(cp('map'))&&await exists(cp('services')))await c('services');
  await c('map');
 }
 let n=0;
 try{
  await q.load(file);
  for(current of proof.orders){
   const {type,id,to,offerId}=current,b=g.battle;
   if(b){
    if(b.side==='enemy')assert.deepEqual(A.choose(b),current);
    else await q.order({...current,round:b.round,aim:type==='attack'?A.unit(b,current.target).at:null});
   }else if(type==='moveHome'){
    await map();await c('house-route');await c('house-target',to);await c('move-house-paused',to);
   }else if(type==='place'||type==='swap'){
    if(!await exists('[data-cp-scene=prep]')){if(!await exists(cp('prepare')))await map();await c('prepare');}
    await c('pick-prep',id);
    if(type==='swap')await c('swap-armor',current.other);else await c('slot',String(current.slot));
   }else if(type==='accept'){
    await map();if(await exists(cp('contracts-tab')))await c('contracts-tab');
    if(!await exists(cp('accept',offerId)))await c('select-offer',offerId);
    await c('accept',offerId);
   }else if(type==='begin'){await q.begin();await shot('pole-'+n);}
   else if(type==='closeReport')await c('close-report');
   else if(type==='travel'){await map();await c('marker',to);await c('travel',to);}
   else if(type==='pause'){await wait(cp('pause')+':has-text("Wznów marsz")');await c('pause');}
   else if(type==='swapHome'){await map();await c('deck');await c('jobs','stay:'+current.stay);await shot('pacjent');}
   else assert.equal(type,'tick');
   g=F.transition(g,current);
   if(type==='tick'&&g.campaign.paused&&!g.campaign.travel){await wait(g.campaign.undertaking?cp('begin'):cp('pause')+':has-text("Puść czas")');}
   if(!g.battle&&b){
    await wait(cp('close-report'));await shot('raport-'+n);
    assert.deepEqual(await save('raport-'+n),JSON.parse(B.exportSave(g.campaign)));n++;
   }
  }
  assert.equal(n,2);
  await c('close-report');await c('deck');await shot('dom-po-drugiej');
  console.log(plan,proof.stages.at(-1).house,proof.stages.at(-1).team.map(u=>u[0]+':'+u[1]).join(' '));
 }catch(e){
  console.error(current,(await p.locator('body').innerText()).slice(0,490));await shot('blad');throw e;
 }finally{await q.close();}
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nj-meeting-'));
 console.log(dir);
 for(const plan of (process.env.NJ_CASES||'care,park,stay').split(','))await run(plan,path.join(dir,plan));
})().catch(e=>{console.error(e);process.exitCode=1;});
