'use strict';
// Public carry from the earlier game; the price and timing are checked in
// view, not inferred from a list of selectors. No state is changed with JS.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),a=require('node:assert/strict');
const {launch,cp}=require('./rider.cjs'),B=require('../campaign/core.cjs');
const {save}=require('./diag/ostatni-krok.cjs').run();
const expected=B.importSave(save),base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-hand-'));
const initial=path.join(__dirname,'fixtures/cut/01-lekcja-bez-nauczyciela.json');
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]]){
  const t=await launch(path.join(base,String(width)),{width,height}),{p,shot,c,first}=t;
  async function inspect(sel){
   const r=await first(sel).evaluate(el=>{
    const {x,y,width:w,height:h}=el.getBoundingClientRect();
    const inside=el.contains(document.elementFromPoint(x+w/2,y+h/2));
    return {text:el.innerText,visible:inside&&y>=0&&y+h<=innerHeight,x,y,bottom:y+h};
   });
   a(r.visible,sel+' '+JSON.stringify(r));return r.text;
  }
  try{
   const now=new Date('2026-12-16T01:00:00Z');await p.clock.install({time:now});
   await t.load(initial);await p.clock.pauseAt(new Date(now.getTime()+60000));
   await shot('01-przejecie');
   await inspect(cp('deck'));a.match(await inspect('[data-cp-reserve-note]'),/3/);
   await c('deck');await shot('02-izba');await c('jobs','wait:32');await p.clock.runFor(12000);
   const ready=await t.save('kontrola');
   a.equal(ready.state.hour,32);a.equal(ready.state.gold,10);a.equal(ready.state.rations,12);
   await c('jobs','gather');await c('prepare');
   for(const id of ['nera','miran']){
    if(!await t.exists(cp('repair',id)))await c('pick-prep',id);
    await c('repair',id);
   }
   await c('deck');await c('map');await shot('03-wybor');
   const ids=await p.locator(cp('select-offer')).evaluateAll(els=>els.map(el=>el.dataset.cpId));
   a.equal(ids.length,4);a(ids.includes('first-recover'));
   for(const id of ids)await inspect(cp('select-offer',id));
   for(const id of [...ids.filter(k=>k!=='first-recover'),'first-recover']){
    await c('select-offer',id);await inspect(cp('accept',id));
    await inspect('[data-cp-time-bill]');
   }
   await shot('04-umowa');await c('accept','first-recover');await p.clock.runFor(8000);
   a.deepEqual((await t.save('przed')).state,expected);
   const time=await inspect('[data-cp-time-bill]');await inspect(cp('begin'));await shot('05-rusz');
   a.match(time,/42/);a.match(time,/1–3/);a.match(time,/48/);
   console.log(width,ids.join(','),time);
  }catch(e){await shot('blad');throw e;}finally{await t.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});

