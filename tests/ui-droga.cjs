'use strict';
// Odtworzenie pierwszego przejścia 04a i skróconej drogi do naprawy.
// Zwykłe przyciski, eksporty i pliki graficzne; bez regulowania stanu gry.
const {launch,cp}=require('./rider.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const where=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-cennik-'));
// Archive 04a replays the raw pixels in tools/dzienniki. Newer layouts have
// moved the controls: replay the same legal choices here, not the old pixels.
const trace=require('./diag/trzecia.cjs'), A=require('../battle/core.cjs');
const balances=c=>[c.hour,c.gold,c.rations];
async function replay(q){
 const {p}=q;
 const era=new Date('2026-12-15T12:00:00Z');
 await p.clock.install({time:era});
 await q.start({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true});
 await p.clock.pauseAt(new Date(era.getTime()+60000));
 await q.c('hire','nera');await q.c('map');await q.c('accept','first-ford');await p.clock.runFor(7000);
 assert.deepEqual((await q.save('przed')).state,JSON.parse(trace.pre).state);
 await q.begin();
 let b=A.create(trace.input);
 for(const t of trace.states){
   const c=t.orders[0];
   await q.wait('[data-step="'+b.step+'"][data-bt-side=player]');
   await q.order({...c,round:b.round,aim:c.target&&A.unit(b,c.target)?.at});
   for(let i=0;i<15&&await q.exists('[data-bt-side="enemy"]');i++)await p.clock.runFor(150);
   b=t.state;
 }
 await q.wait(cp('home-from-report'));
 const out=(await q.save('wynik')).state;
 assert.deepEqual([out.gold,out.completed.length],[45,1]);assert.deepEqual(out,trace.end.campaign);
 const total=await q.first('[data-cp-heal-bill]').innerText();
 assert.match(total,/3 .*1.*10 monet.*6 godz.*za osobę.*30 monet.*18 godz/);
 console.log('Pierwsza wyprawa:',balances(out));
}
async function box(q,s){
 const state=await q.first(s).evaluate(el=>{
  const {x,y,width:w,height:h}=el.getBoundingClientRect();
  const visible=document.elementFromPoint(x+w/2,y+h/2)?.closest('button')===el;
  return {name:el.innerText,x,y,w,h,visible,ok:x>=0&&x+w<=innerWidth+1&&y>=0&&y+h<=innerHeight+1};
 });
 assert.ok(state.visible&&state.ok,JSON.stringify(state));return state.name;
}
async function repair(q,label,fromService=false){
 const {p,c}=q;
 const open=await box(q,cp('prepare'));
 assert.match(open,/napraw/i);
 if(fromService){
   await c('services'); await box(q,cp('prepare'));
 }
 await c('prepare');
 const act=await box(q,cp('repair-squad'));assert.match(act,/18/);
 await q.shot(label+'-oferta');
 await c('repair-squad');await q.click('[data-nj=confirm]');
 const after=(await q.save(label+'-zrobione')).state;
 assert.deepEqual([after.hour,after.gold],[38,21]);
 for(const [id,cap] of Object.entries({miran:5,nera:5,lena:8})){
   const u=after.roster[id];assert.deepEqual([u.hp,u.equipment.durability],[10,cap]);
 }
 console.log(label,open,act,'3 osoby po naprawie',balances(after));
 return after;
}
async function main(){
 console.log(where);
 const q=await launch(where,{width:1280,height:720});const {p,c,shot}=q;
 let original;
 try{
   await replay(q);
   await c('home-from-report');await p.clock.runFor(7000);
   // Modern returning companies arrive at their own settlement, not a paid service.
   await q.wait(cp('jobs','stay:nera'));
   for(const what of ['stay:nera','invite','stay:lena','wait:30'])await c('jobs',what);
   await p.clock.runFor(9000);
   await c('jobs','gather');await c('jobs','stay:miran');await c('jobs','wait:38');await p.clock.runFor(5000);
   await shot('pauza');
   const sb=await p.locator('.nj-clock-stop').evaluate(e=>[e.innerText,e.clientWidth>=e.scrollWidth,e.getBoundingClientRect().bottom]);
   assert.match(sb[0],/Miran/);assert.ok(sb[1]&&sb[2]<60,JSON.stringify(sb));
   await c('jobs','join:miran');await c('house-collect');await shot('w-osadzie');
   assert.equal(await p.locator('.nj-clock-stop').innerText(),'');
   const before=(await q.save('gotowi')).state;assert.deepEqual(balances(before),[38,39,9]);
   original=await repair(q,'1280');
   await c('services');await c('map');await c('deck');await c('ward-pay');await c('map');
   await c('accept','first-recover');await p.clock.runFor(7000);
   const there=(await q.save('mlyn')).state;assert.deepEqual(balances(there),[48,5,5]);
   await c('begin');await q.wait('[data-bt-side="player"]');await shot('lista');
   console.log('Dojście do młyna:',balances(there));
 }catch(e){await shot('blad');throw e;}finally{await q.close();}
 const small=await launch(where,{width:1152,height:648});
 try{
   await small.load(path.join(where,'gotowi.json'));
   await small.c('deck');
   await small.shot('w-osadzie-1152');
   assert.deepEqual(await repair(small,'1152',true),original);
 }catch(e){await small.shot('blad-1152');throw e;}finally{await small.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
