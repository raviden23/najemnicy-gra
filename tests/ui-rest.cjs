'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const F=require('../app/flow.cjs'),B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const inputs=require('./first-session.json'),{launch,cp}=require('./rider.cjs');
const start={name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true};
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nj-rest-')),q=await launch(dir);
 console.log(dir);
 const {p,click,shot,c,wait,save}=q;
 let g=F.open(B.create(start)),run=0;
 const act=cmd=>{g=F.transition(g,cmd);return g.campaign;};
 try{
 for(let i=0;i<inputs.length;i++){
  const cmd=inputs[i],b=g.battle;
  if(cmd.type==='begin'){
    const file=path.join(dir,'przed.json');fs.writeFileSync(file,B.exportSave(g.campaign));
    await q.load(file);await q.begin();
  }
  if(b?.side==='enemy')a.deepEqual(A.choose(b),cmd);
  if(b?.side==='player'){
    const selector='[data-nj=all-guard]';
    if(cmd.type==='guard'&&b.round>=6&&F.standDown(b).length===3){
      await wait(selector);await shot('gotowi-'+b.round);
      const box=await p.locator(selector).boundingBox();a(box.x>=0&&box.y>0&&box.x+box.width<=p.viewportSize().width);
      await click(selector);
      act({type:'guardRemaining',round:b.round,step:b.step});i+=2;run++;continue;
    }
    await q.order({...cmd,round:b.round,aim:cmd.target&&A.unit(b,cmd.target)?.at});
    if(b.round===1&&cmd.actor==='dobek'&&cmd.type==='attack')await shot('pierwsza-odpowiedz');
  }
  act(cmd);
 }
 a.equal(run,2);await wait(cp('close-report'));a.deepEqual((await save('raport')).state,g.campaign);
 await c('close-report');await c('travel','home');await wait(cp('services'));await c('services');
 await c('prepare');for(const id of ['lena','miran']){await c('pick-prep',id);await c('repair',id);}
 await c('deck');await c('house-collect');
 for(const id of ['ira','lena'])await c('jobs','stay:'+id);
 await c('services');await c('train','dobek');await shot('lekcja');
 let s=(await save('po-lekcji')).state;
 a.deepEqual([s.hour,s.gold,s.rations,s.roster.ira.hp,s.roster.lena.hp,s.home.jobs.care.lena],[28,9,12,10,9,4]);
 await c('deck');await shot('prognoza');await c('pause');
 await wait('[data-nj=step]');
 await p.waitForTimeout(1500);await shot('po-pauzie');
 const t=(await save('po-pauzie')).state;a.deepEqual([t.hour,t.paused,t.gold,t.rations,t.roster.lena.hp],[32,true,9,12,10]);
 await q.resume();a.deepEqual((await save('wznowienie')).state,t);
 console.log('R6/R7 ×3 → ×1; 3/3; lekcja h28, opieka h32, 9 monet, 12 racji; zapis zgodny.');
 }catch(err){await shot('blad');throw err;}finally{await q.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

