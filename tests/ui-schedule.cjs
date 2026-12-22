'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {launch}=require('./rider.cjs');
const root=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-sched-'));
async function inspect(w,h,m){
 const q=await launch(path.join(root,String(w)),{width:w,height:h}),{p,c,shot,save,click,cp,exists}=q;
 const plan='[data-nj-plan]',shotPlan=async key=>{
  await q.wait(plan);await shot(key);
  const box=await p.locator(plan).evaluate(el=>{
    const aside=el.closest('aside'),r=el.getBoundingClientRect(),a=aside.getBoundingClientRect();
    return {y:Math.ceil(r.bottom-a.bottom),x:Math.ceil(r.right-a.right),over:el.scrollWidth-el.clientWidth,tab:el.querySelector('table').innerText.split('\n')};
  });
  console.log(w,key,JSON.stringify(box));assert(box.over<=1);assert(box.x<1);assert(box.y<=0);return box;
 };
 try{
   await q.start({seed:246013,name:'Żółta Flotylla',homeMode:m,stewardship:true});
   await c('hire','ira');await c('map');
   const before=await save('ustawienie');
   await c('house-route');
   if(m==='fixed'){
     await shotPlan('stala');assert(!await exists(cp('house-target','ford')));
     assert.deepEqual(await save('po-prognozie'),before);return;
   }
   await c('house-target','mill');await shotPlan('brak');
   assert(await p.locator(cp('move-house','mill')).isDisabled());
   await c('house-target','ford');const box=await shotPlan('wyjazd');
   assert((await p.locator(plan).innerText()).includes('6 h po oddziale'));
   assert.deepEqual(await save('po-prognozie'),before);
   await c('move-house-paused','ford');await shotPlan('na-kursie');
   await c('contracts-tab');await c('accept','first-ford');await q.wait(cp('begin'));await c('house-route');
   await shotPlan('wyprzedzili');assert((await p.locator(plan).innerText()).includes('6 h po oddziale'));
   await c('contracts-tab');await c('leave-offer');await c('house-route');
   for(let i=0;i<6;i++)await click('[data-nj=step]');
   await shotPlan('razem');
   const actual=await save('na-brodzie');assert.equal(actual.state.home.fuel,2);assert.equal(actual.state.home.place,'ford');
   assert.equal(actual.state.home.stock.food,0);
 }catch(e){await shot('blad');throw e;}
 finally{await q.close();}
}
(async()=>{for(const args of [[1280,720,'mobile'],[1152,648,'mobile'],[1366,768,'fixed'],[1920,1080,'mobile']])await inspect(...args);})().catch(e=>{console.error(e);process.exitCode=1;});

