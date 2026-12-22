'use strict';
// Check the optional ordinary saves from the actual game archive; no
// changes to the page, storage, simulation, clock or input files.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const dir=path.resolve(process.argv[2]||'.');
const binary=process.env.CHROMIUM||path.resolve('../tmp/browser-tests/chromium');
const out=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-examples-'));
fs.mkdirSync(out,{recursive:true});
const start=path.join(dir,'Zapisy','Po-brodzie.json');
const loss=path.join(dir,'Zapisy','Po-rozbiciu.json');
const errors=[];
let browser;
(async()=>{
 browser=await chromium.launch({headless:true,args:['--disable-gpu'],...(fs.existsSync(binary)?{executablePath:binary}:{})});
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1366,height:768}});
 const p=await ctx.newPage();p.setDefaultTimeout(5600);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
 const click=sel=>p.locator(sel).first().click();
 const file=async f=>{
   const event=p.waitForEvent('filechooser');
   await click('[data-nj=load]:visible');
   await (await event).setFiles(f);
 };
 const verify=async(original,id)=>{
   const event=p.waitForEvent('download');
   await p.keyboard.press('Control+s');
   const exported=path.join(out,id+'.json');await(await event).saveAs(exported);
   assert.deepEqual(JSON.parse(fs.readFileSync(exported)),JSON.parse(fs.readFileSync(original)));
 };
 await p.goto(pathToFileURL(path.join(dir,'Najemnicy.html')).href);
 await file(start);await p.locator('[data-cp-action=close-report]').waitFor();
 await verify(start,'przeprawa');
 await click('[data-nj=manage]');await file(loss);await click('[data-nj=cancel]');
 await verify(start,'anulowana-zmiana');
 await click('[data-nj=manage]');await file(loss);await click('[data-nj=confirm]');
 await verify(loss,'strata');await click('[data-cp-action=close-report]');
 await p.locator('[data-cp-id=relief-1]').first().waitFor();assert.deepEqual(errors,[]);
 const loadOther=async (original,report=true)=>{
   await click('[data-nj=manage]');await file(original);await click('[data-nj=confirm]');
   await p.locator(report?'[data-cp-action=close-report]':'[data-cp-action=deck]').first().waitFor();
 };
 const a=path.join(dir,'Zapisy','Spotkanie-przy-brodzie.json');
 const b=path.join(dir,'Zapisy','Przed-rogatkami.json');
 const rota=path.join(dir,'Zapisy','Dyzur-Leny.json');
 await loadOther(a,false);await verify(a,'spotkanie');
 const job=key=>click('[data-cp-action=jobs][data-cp-id="'+key+'"]');
 await click('[data-cp-action=deck]');await job('tab:yard');await job('build');
 await p.screenshot({path:path.join(out,'plac.png')});
 await loadOther(rota,false);await verify(rota,'dyzur');
 await click('[data-cp-action=deck]');await job('level:care:0');
 await click('[data-nj=step]');await job('tab:log');
 const d=p.waitForEvent('download');await p.keyboard.press('Control+s');
 const changedFile=path.join(out,'zmiana.json');await(await d).saveAs(changedFile);
 const changed=JSON.parse(fs.readFileSync(changedFile));
 assert.equal(changed.state.home.work.lesson.elapsed,1);
 assert.equal(changed.state.roster.lena.hp,3);
 await p.screenshot({path:path.join(out,'dyzur.png')});
 const firstPlan=path.join(dir,'Zapisy','Plan-Dobka.json');
 await loadOther(firstPlan,false);await verify(firstPlan,'plan-dobka');
 await loadOther(b);await verify(b,'rogatki');
 await click('[data-cp-action=close-report]');await click('[data-cp-action=marker][data-cp-id=ford]');
 await click('[data-cp-action=travel][data-cp-id=ford]');await p.locator('[data-cp-action=services]').waitFor();
 await p.screenshot({path:path.join(out,'postoj.png')});
 for(const [name,anchor] of [['Miejsce-przy-ogniu','[data-maryna="available"]'],['Dwie-prace','[data-jo-choice]']]){
   const original=path.join(dir,'Zapisy',name+'.json');
   await click('[data-nj=manage]');await file(original);await click('[data-nj=confirm]');
   const panel=p.locator('[data-cp-scene]').first();await panel.waitFor();
   if(await panel.getAttribute('data-cp-scene')==='hire')await click('[data-cp-action=map]');
   await verify(original,name);
   if(await panel.getAttribute('data-cp-scene')!=='deck')await click('[data-cp-action=deck]');
   await p.locator(anchor).first().waitFor();
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 for(const name of ['Spotkanie-w-mlynie','Zwiadowca','Zbiorka']){
   const original=path.join(dir,'Zapisy',name+'.json');
   await loadOther(original,false);await verify(original,name);
   if(name==='Spotkanie-w-mlynie'){
      assert.deepEqual(require('./version10.cjs').state10(JSON.parse(fs.readFileSync(original)).state),require('./fixtures/tor/Olin-pusto.json').state);
      await p.locator('[data-cp-action=begin-wheel]').first().waitFor();
   }
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 for(const name of ['Ostatnia-lodz','Dwie-kuracje']){
   const file=path.join(dir,'Zapisy',name+'.json');
   await loadOther(file,name==='Ostatnia-lodz');await verify(file,name);
   if(name==='Ostatnia-lodz'){
     await click('[data-cp-action=dock]');await p.locator('[data-cp-action=boat-trip]').waitFor();
   }else await p.locator('[data-cp-dock]').waitFor();
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 for(const name of ['Na-rozstajach','Przed-posilkiem','Dwa-kursy','Pod-innym-dachem']){
   const sample=path.join(dir,'Zapisy',name+'.json');
   await loadOther(sample,false);await verify(sample,name); 
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 for(const [key,version] of [['NJ_LEGACY',3],['NJ_02',6],['NJ_03',9],['NJ_04',10],['NJ_05',10],['NJ_051',10],['NJ_06',10],['NJ_07',11],['NJ_08',11]])if(process.env[key]){
   const B=require('../campaign/core.cjs');
   for(const filename of ['Po-brodzie.json','Po-rozbiciu.json']){
     const legacy=path.resolve(process.env[key],'Zapisy',filename);
     const data=fs.readFileSync(legacy,'utf8'),old=JSON.parse(data);
     assert.equal(old.version,version);
     await loadOther(legacy);
     const event=p.waitForEvent('download');
     await p.keyboard.press('Control+s');
     const dest=path.join(out,'migracja-'+key+'-'+filename);await(await event).saveAs(dest);
     const updated=JSON.parse(fs.readFileSync(dest));
     assert.equal(updated.version,11);assert.deepEqual(updated.state,B.importSave(data));
     assert.deepEqual(updated.state.completed,old.state.completed);
     assert.deepEqual(updated.state.roster,old.state.roster);
     assert.equal(updated.state.gold,old.state.gold);if(version===9){
       assert.equal(updated.state.fordFromBattle,old.state.fordFromBattle);
       assert.equal(updated.state.fordGroupsFromBattle,old.state.serials.battle+1);
       assert.equal(updated.state.maryna,null);
     }else if(version===10){
       assert.deepEqual(updated.state.quay,{from:old.state.serials.battle+1,boat:null});
     }else if(version===11)assert.deepEqual(updated.state,old.state);
     else{assert.equal(updated.state.fordFromBattle,null);assert(!updated.state.home.jobs);}
     assert.equal(fs.readFileSync(legacy,'utf8'),data);
   }
   console.log('OK: two original format',version,'files import as v11 without applying any rewards again.');
 }
 assert.deepEqual(errors,[]);
 console.log('OK: all seventeen archive examples, cancellation, recovery, field duties and meeting by the ford.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>browser?.close());
