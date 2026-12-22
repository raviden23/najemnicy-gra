'use strict';
const {launch,cp}=require('./rider.cjs'),{sim}=require('./rota.cjs');
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-ship-'));
async function play(mode,meet,options={}){
 const name=mode+'-'+meet+'-'+(options.branch||'control');
 const proof=sim({mode,meet,...options}),folder=path.join(base,name);
 const q=await launch(folder),{p,wait,c,click,exists,save,shot}=q;
 const scene=key=>'[data-cp-scene="'+key+'"]';
 const board=async()=>{
   if(await exists(scene('map')))return;
   if(!await exists(cp('map'))&&await exists(cp('services')))await c('services');
   await c('map');
 };
 const deck=async()=>{
   if(!await exists(scene('deck'))){
    if(!await exists(cp('deck')))await board();
    await c('deck');
   }
 };
 const prep=async()=>{if(await exists(scene('prep')))return;if(!await exists(cp('prepare')))await board();await c('prepare');};
 const job=k=>c('jobs',k);
 let now='idle',action;
 try{
  await q.start(proof.start);
  const clicks=[];let previous=0;
  p.on('console',m=>{if(m.text().startsWith('nj-proof:'))clicks.push({stage:now,...JSON.parse(m.text().slice(9))});});
  const observe=()=>p.evaluate(()=>addEventListener('click',evt=>{
    if(!evt.isTrusted)return;  // exclude the auto-generated invisible download link
    const element=evt.target.closest('button,summary,[data-hex],[data-pick]')||evt.target,d=element.dataset;
    const screen=document.querySelector('[data-cp-scene]')?.dataset.cpScene||'pole';
    if(d.nj==='ledger'||d.nj==='resume')return; // separate inspection / restart checks
    console.info('nj-proof:'+JSON.stringify({screen,action:d.cpAction||d.bt||d.nj||d.hex||d.pick||element.tagName,id:d.cpId||d.id||null}));
  },true));
  await observe();
  for(const stage of proof.stages){
   now=stage.label;
   let grouped=false;
   for(const cmd of stage.orders){
    action=cmd;
    const {type,id,x,y,kind,stay,offerId,to,policy}=cmd;
    if(cmd.round){await q.order(cmd);continue;}
    if(type==='hire'){
     if(!await exists(cp('hire',id))){await board();await c('hire-scene');}
     await c('hire',id);
    }
    if(['train','heal','sell'].includes(type)||(type==='buyRation'&&!cmd.qty)){
     if(!await exists(scene('services'))){await board();await c('services');}
     if(type==='buyRation')await c('buy-ration');else await c(type,id||cmd.itemId);
    }
    if(type==='deck'){
      await deck();await job('tab:yard');await job('build');await shot('plan-'+kind);
    }
    if(type==='priority'){await deck();await job('level:'+cmd.job+':'+cmd.level);}
    if(type==='moveHome'){await board();if(!await exists(cp('house-target',to)))await c('house-route');await c('house-target',to);await c('move-house-paused',to);}
    if(type==='wardPledge'){
      await board();if(await exists(cp('contracts-tab')))await c('contracts-tab');
      if(!await exists(cp('accept',cmd.offerId)))await c('select-offer',cmd.offerId);
      await click('.cp-ward-offer summary');await c('ward-pledge',cmd.offerId+'|'+cmd.place);await shot('pledge');
    }
    if(type==='buyRation'&&cmd.qty){await board();if(!await exists(cp('accept','late-toll')))await c('select-offer','late-toll');await c('buy-road-ration',String(cmd.qty));}
    if(type==='waitHour')await click('[data-nj=step]');
    if(type==='accept'){
     await board();if(await exists(cp('contracts-tab')))await c('contracts-tab');if(!await exists(cp('accept',offerId)))await c('select-offer',offerId);await c('accept',offerId);
    }
    if(type==='begin'){await q.begin();await shot('pole-'+now);}
    if(type==='closeReport')await c('close-report');
    if(type==='travel'){await board();await c('travel',to);await wait(cp('services'));}
    if(type==='place'){await prep();await c('pick-prep',id);await c('slot',String(cmd.slot));}
    if(type==='swapHome'){await deck();await job('stay:'+stay);}
    if(type==='yardTrain'){await deck();if(!await exists(cp('jobs','lesson:'+id+':'+cmd.skill)))await job('tab:yard');await job('lesson:'+id+':'+cmd.skill);}
    if(type==='houseCollect'){await deck();if(!await exists(cp('house-collect')))await job('tab:stores');await c('house-collect');}
    if(type==='fieldJoin'){await deck();await job('join:'+id);if(await exists('#nj-dialog[open] [data-nj=confirm]'))await click('#nj-dialog[open] [data-nj=confirm]');}
    if(type==='swap'){await prep();await c('pick-prep',id);await c('swap-armor',cmd.other);}
    if(type==='repair'){
      if(process.env.NJ_BATCH==='1'&&now==='afterLesson'){
       if(!grouped){await prep();assert.equal(stage.orders.filter(o=>o.type==='repair').length,4);await c('repair-squad');await click('[data-nj=confirm]');grouped=true;}
      }else{await prep();await c('pick-prep',id);await c('repair',id);}
    }
   }
   if(['ford','night','toll','seal','list','late','south','barrel'].includes(now))await wait(cp('close-report'));
   const observed=await save(now),predicted=JSON.parse(stage.save);
   if(now==='ford'){
    assert(predicted.state.completed.at(-1).wardGiven);
    assert(!/odzyskane żelazo/i.test(await p.locator('.cp-loot').innerText()));
    assert.match(await p.locator('[data-cp-ward-result]').innerText(),/żelazo/i);
   }
   if(JSON.stringify(predicted)!==JSON.stringify(observed))fs.writeFileSync(path.join(folder,'expected-'+now+'.json'),stage.save);
   assert.deepEqual(observed,predicted);
   await shot(now);
   if(now==='ford'||now==='barrel'){await click('[data-nj=ledger]');await shot('ledger');await p.keyboard.press('Escape');}
   if(now==='toll'){
     await q.resume();await wait(cp('close-report'));await observe();
     assert.deepEqual(await save('after-restart'),observed);
   }
   if(now==='barrel'){await c('close-report');assert(!await exists(cp('accept')));await shot('region');}
   console.log(mode,meet,now,stage.hour,stage.gold,stage.meal,stage.fuel,'clicks',clicks.length-previous);previous=clicks.length;
   fs.writeFileSync(path.join(folder,'klikniecia.json'),JSON.stringify(clicks,null,2));
  }
 }catch(e){await shot('ERROR');console.error(now,action,(await p.locator('body').innerText()).slice(0,500));throw e;}
 finally{await q.close();}
}
(async()=>{
const cases=[['mobile','ford',{branch:'opieka'}],['mobile','ford',{care:false,branch:'pilne'}],
 ['mobile','ford',{lesson:false,branch:'bez-nauki'}],['fixed','home',{care:false,branch:'pilne'}],
 ['mobile','ford',{care:false,helper:true,branch:'runa'}],['mobile','ford',{direct:true,branch:'przedpłata'}],
 ['mobile','ford',{lesson:false,all:true,branch:'region'}]];
for(const args of cases.slice(+(process.env.NJ_FROM||0),+(process.env.NJ_TO||cases.length)))await play(...args);
console.log('OK:',base);
})().catch(e=>{console.error(e);process.exitCode=1;});
