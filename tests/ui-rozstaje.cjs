'use strict';
// A round trip through the actual controls. No injected state or extra API.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {launch,cp}=require('./rider.cjs'),CLI=require('../tools/cli.cjs');
const source=name=>path.resolve(__dirname,'fixtures/rozstaje/'+name+'.json');
async function story(w,h,kind,start,body){
 const dir=fs.mkdtempSync(path.join(process.env.NJ_PROOF||os.tmpdir(),'zjazd-'+kind+'-'+w+'-'));
 const q=await launch(dir,{width:w,height:h}),file=source(start),cli=CLI.create({load:file});
 const both=async(cmd,id)=>{await q.c(cmd,id);cli.step(cmd+(id?' '+id:''));};
 const hit=async css=>{
  const ok=await q.first(css).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));});
  assert.ok(ok,css+' not clickable');
 };
 const check=async name=>{
   const raw=await q.save(name),out=path.join(dir,name+'-cli.json');
   cli.save(out);assert.deepEqual(raw,JSON.parse(fs.readFileSync(out)));
   return raw.state;
 };
 const ride=async selector=>{
   cli.step('dojazd');await q.wait(selector);
   if(selector!==cp('begin'))await q.p.locator('[data-nj=step]').waitFor({state:'visible',timeout:14000});
 };
 try{
   await q.load(file);
   await body({q,cli,hit,both,check,ride});
   console.log('OK',w,h,kind);
 }catch(e){await q.shot('blad');throw e;}finally{await q.close();}
}
async function run(w,h){
 const early='wczesny-przystanek-h51',late='pozny-przystanek-h51',goal='sealed-recovery';
 await story(w,h,'ira',early,async({q,cli,both,check,ride,hit})=>{
   await both('deck');await both('jobs','level:fuel:2');
   assert.match(await q.first('[data-job=food]').innerText(),/zachowano 2\/4/);
   await both('map');await both('travel','ford');await ride(cp('deck'));
   await both('deck');await both('jobs','stay:ira');
   for(const [i,role] of ['racje','odpoczynek','racje'].entries()){
     if(i===1)await both('jobs','level:fuel:0');
     if(i===2)await both('house-collect');
     const wait=cp('jobs','wait:66'),line='Wtedy: Ira → '+role;
     assert.ok((await q.first(wait).innerText()).includes(line));assert.ok(cli.show().includes(line));
     await hit(wait);await q.shot('prognoza-'+i);
     const st=await check('plan-'+i);assert.equal(st.hour,58);
   }
 });
 await story(w,h,'do-domu','poludnie-66',async({q,both,check,ride,hit})=>{
   await hit(cp('home-from-report'));await both('home-from-report');
   await ride(cp('jobs','join:ira'));await hit(cp('services'));
   const s=await check('wejscie');await q.shot('osada');
   assert.deepEqual([s.hour,s.gold,s.rations,s.home.crew],[72,61,4,['ira']]);
 });
 await story(w,h,'paliwo','dwa-kursy-h16',async({q,cli,hit,both,check})=>{
   assert.equal(await q.first(cp('trial','wika')).isDisabled(),true);
   assert.match(await q.first('[data-cp-recruit=wika]').innerText(),/Próba nic nie zawęzi/);
   assert.doesNotMatch(cli.commands(),/trial wika/);
   assert.match(cli.show(),/Próba nic nie zawęzi/);
   await both('map');await both('house-route');await both('house-target','mill');
   const plan=await q.first('[data-fuel-plan]').innerText();
   assert.match(plan,/o 24 → dojazd o 44/);assert.match(plan,/o 32 → dojazd o 52/);
   await q.shot('cel');await hit(cp('drop-course'));await both('drop-course');
   await hit(cp('jobs','level:fuel:2'));await hit(cp('jobs','course:mill'));
   await q.shot('zlecenia');await both('jobs','level:fuel:2');
   const s=await check('pilne');assert.equal(s.home.jobs.levels.fuel,2);assert.equal(s.home.work.reserveFuelTo,null);
   await both('jobs','course:mill');const r=await check('cel2');assert.equal(r.home.work.reserveFuelTo,'mill');
   assert.equal(r.home.jobs.levels.fuel,2);assert.equal(r.hour,16);assert.equal(r.home.travel,null);
 });
 await story(w,h,'inna-trasa','dwa-kursy-h62',async({q,cli,hit,both,check})=>{
   await both('house-route');await both('house-target','home');
   await both('jobs','course:home');await both('house-target','mill');
   const visible=async()=>{
     const r=await q.first('.cp-map-panel').evaluate(el=>{
       const bottom=el.getBoundingClientRect().bottom;
       return {scroll:el.scrollTop,delta:Math.max(...[...el.querySelectorAll('.cp-map-controls button')].map(btn=>btn.getBoundingClientRect().bottom-bottom))};
     });
     assert.equal(r.scroll,0);assert.ok(r.delta<=0,JSON.stringify(r));
     for(const id of ['home','north','south','ford','mill'])await hit(cp('marker',id));
     await hit(cp('drop-course'));await hit(cp('services'));
   };
   await q.shot('przed-zmiana');
   assert.match(await q.first('[data-fuel-plan]').innerText(),/Zastąpi cel: Sucha Łacha/);
   await hit(cp('jobs','course:mill'));await visible();
   assert.equal((await check('cel-dom')).home.work.reserveFuelTo,'home');
   await both('jobs','course:mill');await both('house-target','home');
   await visible();const after=await check('cel-mlyn');
   assert.equal(after.home.work.reserveFuelTo,'mill');assert.equal(after.hour,62);
   await both('contracts-tab');assert.equal(await q.exists('[data-fuel-plan]'),false);
 });
 await story(w,h,'zmiana','dzialo-sie-h67',async({q,cli,hit,both,check})=>{
   const css='[data-cp-shift] '+cp('care-from-report');
   await hit(css);await hit(cp('close-report'));await hit(cp('home-from-report'));
   assert.match(await q.first(css).innerText(),/66 · Szarobrody Bród: Ira po opiece/);
   await q.shot('w-trakcie');
   await both('care-from-report');const s=await check('w-osadzie');
   assert.equal(s.hour,67);assert.equal(s.roster.ira.hp,10);
   assert.equal(s.place,'mill');assert.equal(s.home.place,'ford');assert.ok(!s.home.travel);
   assert.equal(await q.p.locator('[data-cp-id="join:ira"]').count(),0);
   await hit(cp('map'));
 });
 await story(w,h,'meldunek',early,async({q,hit,check})=>{
   await q.c('select-offer','southern-ford');await q.c('house-route');await q.c('house-target','mill');
   await q.c('contracts-tab');await q.c('select-offer','second-ford');
   await hit('[data-scout] summary');await q.click('[data-scout] summary');
   await q.p.waitForFunction(()=>{const d=document.querySelector('[data-scout]'),p=d?.closest('.cp-offers');
     return d&&d.open&&d.querySelector('p:last-of-type').getBoundingClientRect().bottom<=p.getBoundingClientRect().bottom+1;},{},{timeout:2400});
   await hit('[data-scout] summary');await hit('[data-scout] p:last-of-type');
   await q.shot('rozpoznanie');await q.click('[data-scout] summary');
   await hit(cp('accept'));await check('odczyt');
 });
 for(const mode of ['prosto','bez-umowy','postoj','czekaj'])await story(w,h,mode,mode==='czekaj'?late:early,async({q,cli,hit,both,check,ride})=>{
   await both('select-offer',goal);
   const label=await q.first('[data-cp-stop]').innerText();
   assert.match(label,/Szarobrody Bród/);
   for(const id of ['home','ford','north','mill','south'])await hit(cp('marker',id));
   await hit(cp('accept',goal));await q.shot('01-droga');
   if(mode==='bez-umowy'){
     assert.match(label,/po odbiorze \+12/);
     await hit(cp('travel','mill'));
     await both('travel','mill');await ride('[data-nj=step]');
     const f=await check('02-bez-umowy');
     assert.deepEqual([f.hour,f.place,f.undertaking,f.rations,f.home.place,f.home.stock.food],[62,'mill',null,1,'ford',12]);
     await q.shot('03-przyjazd');return;
   }
   if(mode==='czekaj'){
     await hit(cp('plan-home','ford'));await both('plan-home','ford');
     await hit(cp('move-house-paused','ford'));await both('move-house-paused','ford');
     await both('contracts-tab');
   }
   if(mode!=='prosto'){
     await hit(cp('travel','ford'));await both('travel','ford');await ride(cp('deck'));
     const p=await check('02-brzeg');assert.equal(p.hour,58);assert.equal(p.place,'ford');assert.equal(p.undertaking,null);
     if(mode==='czekaj'){
       assert.ok(p.home.travel);
       assert.equal(await q.exists(cp('house-collect')),false);
       await q.click('[data-nj=step]');cli.step('step');
       const a=await check('03-wspolnie');assert.equal(a.hour,59);assert.equal(a.home.stock.food,0);
     }else{
       assert.equal(p.home.stock.food,12);assert.equal(p.rations,6);
       await hit(cp('house-collect'));await both('house-collect');const s=await check('03-odbior');
       assert.equal(s.rations,18);assert.equal(s.home.stock.food,0);
     }
   }
   await hit(cp('accept',goal));await both('accept',goal);await ride(cp('begin'));
   const f=await check('04-umowa');
   assert.deepEqual([f.hour,f.place,f.rations,f.undertaking.early],[mode==='czekaj'?63:62,'mill',mode==='postoj'?13:1,true]);
   await q.shot('05-przyjazd');
 });
 await story(w,h,'kurs','h38',async({q,cli,hit,both,check})=>{
   await both('select-offer','late-toll');await hit(cp('plan-home','ford'));
   assert.match(cli.show(),/Brakuje paliwa: 5/);
   await both('plan-home','ford');await hit(cp('house-refuel'));
   await both('house-refuel');await q.shot('dwa-zegary');assert.match(cli.show(),/o 53 zamiast 49/);
   const z=await check('po-zakupie');assert.equal(z.home.fuel,6);assert.equal(z.home.travel,null);
 });
 await story(w,h,'posilek','dwie-domyslnie-postoj-przed',async({q,cli,hit,both,check})=>{
   await both('deck');const u=cp('jobs','stay:ira');await hit(u);
   assert.match(await q.first('[data-meal]').innerText(),/o 59/);assert.match(cli.show(),/Odbierz racje o 59/);
   for(const mode of ['hover','focus']){
     if(mode==='hover')await q.first(u).hover();
     else {await q.p.mouse.move(4,4);await q.first(u).focus();}
     assert.match(await q.first('[data-cu-notice]').innerText(),/Partia o 60/);
     await q.shot('koszt-'+mode);
   }
   await both('jobs','stay:ira');await q.shot('po-zostawieniu');assert.match(cli.show(),/Partia o 60/);
   for(let i=0;i<2;i++){await q.click('[data-nj=step]');cli.step('step');}
   const x=await check('po-posilku');assert.equal(x.arrears,3);assert.equal(x.home.stock.food,3);
 });
}
(async()=>{for(const [w,h] of [[1152,648],[1280,720]])await run(w,h);})().catch(err=>{console.error(err);process.exitCode=1;});
