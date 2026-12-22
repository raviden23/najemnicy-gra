'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const B=require('../campaign/core.cjs'),{launch,cp}=require('./rider.cjs');
const dir=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-remote-'));
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]])for(const where of ['droga','spotkanie']){
  const root=path.join(dir,width+'-'+where),q=await launch(root,{width,height}),{p,c,wait,exists,save,shot}=q;
  try{
   const initial=path.join(root,'wejscie.json');let s;
   if(where==='spotkanie')s=B.importSave(fs.readFileSync(path.join(__dirname,'fixtures','razem-na-umowie.json'),'utf8'));
   else{
    s=B.create({name:'Koszt zmiany',seed:246013,stewardship:true});
    s=B.dispatch(s,{type:'hire',id:'nera'});
    s=B.dispatch(s,{type:'accept',offerId:'road-toll'});
    s=B.dispatch(s,{type:'tick',hours:1});
   }
   fs.writeFileSync(initial,B.exportSave(s));
   const now=new Date('2026-12-16T01:00:00Z');await p.clock.install({time:now});
   await q.load(initial);await p.clock.pauseAt(new Date(now.getTime()+60000));
   if(!await exists(cp('deck')))await c('map');
   await c('deck');await shot('01-zdalnie');
   const deck=await exists('[data-crew-home]');
   if(process.env.NJ_EXPECT_OLD){
      a.equal(deck,false);a.match(await p.locator('body').innerText(),/tylko w domu/);
      console.log('Poprzednia wersja: '+width+'/'+where+' nie otworzyła osady.'); continue;
   }
   a(deck);
   if(where==='spotkanie') {
     a(await exists(cp('jobs','join:lena')));
     a(await p.locator(cp('jobs','stay:nera')).isDisabled());
   }else{
     a(!await exists(cp('jobs','stay:nera')));a(!await exists(cp('jobs','join:lena')));
   }
   const initialState=B.importSave(fs.readFileSync(initial,'utf8'));
   a.deepEqual((await save('wglad')).state,initialState);
   if(where==='spotkanie')a.match(await p.locator('[data-crew-home]').innerText(),/Zrezygnuj na miejscu/i);
   await c('jobs','level:food:2');const expected=B.dispatch(initialState,{type:'priority',job:'food',level:2});
   await shot('02-po-zmianie');a.deepEqual((await save('zdalna-zmiana')).state,expected);
   await c('map');await q.resume();a.deepEqual((await save('ponowienie')).state,expected);
   if(where==='spotkanie'){
    a.match(await p.locator(cp('deck')).first().innerText(),/zmień skład/i);
    await c('deck');await wait(cp('jobs','join:lena'));
    await c('jobs','join:lena');await shot('03-spotkanie');a.deepEqual((await save('zmiana')).state,B.dispatch(expected,{type:'fieldJoin',id:'lena'}));
    await c('map');await wait(cp('begin'));await c('begin');await shot('04-po-spotkaniu');
   }
   console.log(width+'/'+where+' OK: podgląd, priorytet, odczyt, granice przenosin.');
  }finally{await q.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
