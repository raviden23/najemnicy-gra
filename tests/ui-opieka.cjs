'use strict';
// Bieżący odbiór 07: alternatywa z Listą po A65. Dawna taśma D5 i jej
// asercje pozostają w archiwalnym 06, nie są przepisywane pod ten wynik.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');
const A=require('../battle/core.cjs'),F=require('../app/flow.cjs'),R=require('../battle/reply.cjs');
const {launch,cp}=require('./rider.cjs'),cli=require('../tools/cli.cjs');
const base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-opieka-07-'));
const load=path.resolve(__dirname,'diag/przystan/D5-pre.json');
const readOrders=mode=>require('./diag/przystan/D5-'+mode+'-rozkazy.json');
const lines={
 pickup:'Po podniesieniu: Rynka wraca na B3, atak → Ira',
 rescue:'Po ratunku: Rynka odchodzi na B2',
 handoff:'Po podaniu: Rynka odchodzi na C1',
 deliver:'Po oddaniu: Rynka · dostarcza'
};
async function trial(width,height,parallel=false){
 const q=await launch(path.join(base,width+(parallel?'-07-ratunek':'-07-lista')),{width,height}),{p,shot,click,wait,c,exists,order}=q;
 try{
   const cl=cli.create({load}),read=()=>p.locator('body').innerText();
   const fit=async sel=>{
     const el=p.locator(sel).first();await wait(sel);
     const m=await el.evaluate(x=>{const r=x.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,x.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))]});
     a(m[0]>=0&&m[1]>=0&&m[2]<=width&&m[3]<=height&&m[4],sel+' '+m);
   };
   const showWork=async (b,v,want)=>{
     const btn='[data-bt='+v.type+']';
     a.equal(R.afterWork(b,v),want);await fit(btn);await p.locator(btn).first().hover();
     a.equal(await p.locator('.bt-tip').innerText(),want);
     a(cl.commands().includes(want),want+' in '+cl.commands());
     await shot('rozkaz-'+v.type);
   };
   let g=F.recover(fs.readFileSync(load,'utf8'));
   await q.load(load);await c('deck');cl.step('deck');
   const cmds=readOrders(parallel?'A65':'ledger');
   const seen=new Set();let checkSaved=false;
   for(const v of cmds){
     const b=g.battle;
     if(b?.side==='enemy')a.deepEqual(A.choose(b),v);
     else if(!b){
       if(v.type==='swapHome'){await c('jobs','stay:'+v.stay);cl.step('jobs stay:'+v.stay);}
       else if(v.type==='begin'){
         await c('map');cl.step('map');await fit(cp('begin-wheel'));
         for(const line of [await read(),cl.show()])a.match(line,/bez paliwa i bez przerwy/);
         await c('begin-wheel');cl.step('begin-wheel');await wait('[data-bt-side=player]');
         if(!await exists('[data-nj=speed].nj-is-fast'))await click('[data-nj=speed]');
       }else if(v.type==='closeReport'){
         await fit(cp('care-from-report'));await shot('raport');
         for(const line of [await read(),cl.show()]){
           a.match(line,/Lista dłużników · Miran/);
           a.match(line,/Matryca · Wywiezione przez rywali/);
         }
         await c('care-from-report');cl.step('care-from-report');
       }else throw Error(v.type);
     }else{
       await wait('[data-bt-side=player][data-step="'+b.step+'"]');
       const aim=v.target?A.unit(b,v.target).at:v.to;
       if(v.actor){
         if(!await exists('[data-pick="'+v.actor+'"][aria-pressed=true]'))await click('[data-pick="'+v.actor+'"]');
         cl.step('pick '+v.actor);
       }
       if(v.type==='guard'){
         const rr=R.reply(b,v);a(rr);
         await fit('[data-bt=guard]');
         a.match(await p.locator('[data-bt=guard]').getAttribute('title'),/Do końca rundy/);
         a.match(cl.commands(),/Osłoń się/);
         seen.add('guard');
       }
       if(v.type==='attack'&&!seen.has('attack-guard')){
         await click('[data-hex="'+aim+'"]');cl.step(aim);
         await fit('[data-bt=attack]');await fit('[data-bt=guard]');
         const prediction=R.attackLine(b,v);
         a.equal(await p.locator('[data-reply-body]').innerText(),prediction.body);
         a(cl.show().includes(prediction.body.replace(/\s+/g,' '))||prediction.body.split('\n').every(x=>cl.show().includes(x)));
         seen.add('attack-guard');
       }
       if(!parallel&&lines[v.type]){await showWork(b,v,lines[v.type]);seen.add(v.type);}
       if(checkSaved){
         a.match(await p.locator('.bt-notice').innerText(),/Ratunek:/);
         a.match(cl.show(),/Ratunek:/);checkSaved=false;
       }
       if(v.type==='rescue'){
         a.match(await p.locator('[data-bt-rescue-urgent]').innerText(),/Ira: ratunek z sąsiedniego pola przed odwrotem/);
         a.match(cl.show(),/Ira: ratunek z sąsiedniego pola przed odwrotem/);await fit('[data-bt=guard]');
         checkSaved=true;
         if(parallel){
           const pickup=A.legal(b).find(c=>c.type==='pickup'&&c.actor===v.actor&&c.parcel==='seal');
           a(pickup);
           await showWork(b,pickup,'Po podniesieniu: Osad · atak → Olin');
           await showWork(b,v,'Po ratunku: Osad · atak → Olin');
           await shot('rownolegle');a(seen.has('attack-guard'));console.log(width+'×'+height+': oddzielny legalny wybór podniesienie/ratunek 07.');return;
         }
       }
       a.notEqual(v.type,'retreat','ta droga kończy się dwoma rozstrzygniętymi ładunkami');
       cl.step([v.type,v.actor,aim,v.parcel,v.trace].filter(Boolean).join(' '));
       if(v.type==='attack'&&await exists('[data-bt=attack]'))await click('[data-bt=attack]');else await order({...v,round:b.round,aim});
     }
     g=F.transition(g,v,true);
   }
   a(!parallel,'brak osobnej sceny z podniesieniem i ratunkiem');
   a.deepEqual([...seen].sort(),['deliver','guard','handoff','pickup','rescue']);
   await fit(cp('jobs','stay:ira'));await shot('przed-opieka');
   for(const content of [await read(),cl.show()])a.match(content,/Ira → łóżko[.] Lena: przerwa, zostaje 2\/8 h/);
   await c('jobs','stay:ira');cl.step('jobs stay:ira');
   g=F.transition(g,{type:'swapHome',stay:'ira'},true);
   await shot('dwie-pacjentki');
   const out=await q.save('po');a.deepEqual(out.state,g.campaign);
   a.deepEqual(g.campaign.home.jobs.care,{lena:2});a.equal(g.campaign.hour,22);
   a(g.campaign.home.crew.includes('ira')&&g.campaign.home.crew.includes('lena'));
   for(const content of [await read(),cl.show()]){a.match(content,/Koniec opieki: 30/);a.match(content,/Pełnia sił: 36/);}
   console.log(width+'×'+height+': droga 07 z Listą, osłona, cztery odpowiedzi, terminy Iry/Leny oraz zgodny zapis.');
 }finally{await q.close();}
}
(async()=>{for(const dims of [[1152,648],[1280,720]]){await trial(...dims);await trial(...dims,true);}})().catch(e=>{console.error(e);process.exitCode=1;});
