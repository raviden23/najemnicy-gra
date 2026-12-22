'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const r=path.resolve(__dirname,'..');
const out=path.resolve(process.env.NJ_PROOF||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'nj-mary-')));fs.mkdirSync(out,{recursive:true});
const cli=require(r+'/tools/cli.cjs'),B=require(r+'/campaign/core.cjs'),F=require(r+'/app/flow.cjs'),A=require(r+'/battle/core.cjs');
const {launch}=require('./rider.cjs');
const html=process.argv[2]||r+'/dist/Najemnicy.html';process.argv[2]=r;
const {compare}=require(r+'/tests/diag/rodziny.cjs'),branches=compare();process.argv[2]=html;
const emit=(c,label)=>{const f=path.join(out,label+'.json');fs.writeFileSync(f,B.exportSave(c));assert(B.importSave(fs.readFileSync(f,'utf8')));return f;};
const act=(s,type,data)=>B.dispatch(s,{type,...data});
const open=(...m)=>{let u=cli.create({load:m[0]});for(const c of m.slice(1))if(c!=='map'||!u.commands().includes('deck'))u.step(c);return u;};
function demo(n,mode='mobile'){
 const seed=n<2?246013:530;
 let g=F.open(B.create({name:'Próba wsparcia',seed,homeMode:mode,stewardship:true}));
 for(const cmd of branches[n].orders){
  if(g.battle?.side==='enemy')assert.deepEqual(cmd,A.choose(g.battle));
  g=F.transition(g,cmd);
 }
 assert.deepEqual(g.campaign.completed[0].fordSummary.groups,branches[n].crossed);
 const basename=mode+'-'+n;
 const report=emit(g.campaign,basename+'-report');
 assert(open(report).show().includes('Maryna'));
 let c=act(act(g.campaign,'closeReport'),'travel',{to:'home'});c=act(c,'tick',{hours:c.travel.duration});
 const home=emit(c,basename+'-home');
 const file=open(home,'map','deck');
 if(n===0){assert(!file.commands().includes('jobs invite'));return {report,home};}
 assert(file.commands().includes('jobs invite'));file.step('jobs invite');
 assert(file.show().includes('1/3'));file.step('jobs dismiss');assert(file.show().includes('opuści'));file.step('nie');assert(file.commands().includes('jobs dismiss'));
 file.step('jobs dismiss');file.step('tak');assert(!file.commands().includes('jobs invite'));
 let a=c;for(const id of ['miran','lena','ira'])a=act(a,'swapHome',{stay:id,join:null});
 const full=emit(a,basename+'-full');assert(!open(full,'map','deck').commands().includes('jobs invite'));
 const paid=emit(act(c,'wardPay'),basename+'-paid');
 return {report,home,full,paid,c};
}
async function run(w,h,tag,choice){
 const d=path.join(out,tag),q=await launch(d,{width:w,height:h}),{p,c,cp,click,load,shot,wait,exists,save}=q;
 const stats=[];
 async function jump(f){await p.locator('#nj-file').setInputFiles(f);await click('[data-nj=confirm]');await wait('[data-cp-scene]');if(!await exists(cp('deck')))await c('map');await c('deck');await wait('[data-crew-home]');}
 async function check(key,selector){
   const data=await p.evaluate(selector=>{
    const sc=document.querySelector('.cp-main'),e=document.querySelector(selector),r=e.getBoundingClientRect(),end=sc.getBoundingClientRect().bottom;
    return {text:e.innerText,top:Math.round(r.top),bottom:Math.round(r.bottom),viewEnd:end,horiz:document.body.scrollWidth-innerWidth,off:[...sc.querySelectorAll('button,article,.jo-person-base,p')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText.slice(0,80))};
   },selector);stats.push([key,data]);assert(data.horiz<=0);
   await shot(key);return data;
 }
 try{
   await load(choice.report);await check('raport','[data-maryna-result]');await jump(choice.home);
   await check('zwykla','[data-maryna="available"]');
   await c('jobs','invite');await wait('[data-worker="maryna"]');await check('w-pracy','[data-worker="maryna"]');
   const joined=await save('przyjeta');assert.equal(joined.state.maryna,'joined');
   await c('jobs','dismiss');await click('[data-nj=cancel]');await wait('[data-worker="maryna"]');await c('jobs','dismiss');await click('[data-nj=confirm]');
   assert(!await exists('[data-worker="maryna"]'));assert(!await exists(cp('jobs','invite')));
   assert.equal((await save('rozstanie')).state.maryna,'released');
   await jump(choice.full);await check('brak-miejsca','[data-maryna="full"]');assert(!await exists(cp('jobs','invite')));
   await c('jobs','join:ira');if(await p.locator('[data-nj=confirm]').isVisible())await click('[data-nj=confirm]');
   await c('jobs','invite');const full=await save('pelna');assert.equal(full.state.home.crew.length,2);
   assert.equal(await p.locator('[data-cp-id^="stay:"]:not([disabled])').count(),0);
   await check('trzecia','[data-worker="maryna"]');
   await jump(choice.paid);await check('ugoda','[data-maryna="available"]');await c('jobs','invite');await check('pracuje','[data-worker="maryna"]');
   await q.resume();await c('deck');await wait('[data-worker="maryna"]');await check('po-wznowieniu','[data-worker="maryna"]');
 }catch(e){console.error(p.url(),await p.locator('body').innerText().then(s=>s.slice(0,240)),q.errors);await shot('error');throw e;}
 finally{fs.writeFileSync(path.join(d,'ui.json'),JSON.stringify(stats,null,2));await q.close();}
 console.log(tag,stats.map(([k,q])=>[k,q.bottom<=q.viewEnd,q.off.length]));
}
(async()=>{const a=demo(0),b=demo(1),c=demo(3,'fixed');console.log('CLI 1/3 [1], 2/3 [1,2], 1/3 [2]: OK');
 await run(1280,720,'wedrowny',b);await run(1152,648,'osiadly',c);})().catch(e=>{console.error(e);process.exitCode=1;});



