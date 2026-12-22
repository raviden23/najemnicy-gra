'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'),{launch}=require('./rider.cjs'),cli=require('../tools/cli.cjs');
const here=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-cut-'));
const files=path.join(__dirname,'fixtures','cut');
const sizes=process.env.NJ_SMALL?[[1280,720]]:[[1280,720],[1152,648],[1366,768],[1920,1080]];
async function inspect(width,height){
 const q=await launch(path.join(here,String(width)),{width,height}),{p,c,cp,wait,save,shot}=q;
 const out=[],W=require('../platform/watch.cjs');
 try{
  let first=true;
  const fixtures=fs.readdirSync(files).sort().filter(name=>name.endsWith('.json')).map(n=>path.join(files,n));
  const fileAt=idx=>B.importSave(fs.readFileSync(fixtures[idx],'utf8'));
  const ride=B.dispatch(fileAt(1),{type:'moveHome',to:'ford',pause:true});
  const riding=path.join(here,String(width),'ride.json');fs.writeFileSync(riding,B.exportSave(ride));fixtures.push(riding);
  for(const [ix,act]of [[0,'level:care:0'],[1,'join:lena'],[2,'invite'],[3,'level:food:2'],[4,''],[5,'']]){
   const f=fixtures[ix],tag='h'+(ix+1);
   if(first)await q.load(f);else{await p.locator('#nj-file').setInputFiles(f);await q.click('[data-nj=confirm]');await wait('[data-cp-scene]');}
   first=false;
   if(await q.exists(cp('close-report')))await c('close-report');
   if(!await q.exists(cp('deck')))await c('map');await c('deck');await wait('[data-crew-home]');
   const before=B.importSave(JSON.stringify(await save(tag+'before')));
   if(!act){
     for(const sel of ['[data-cp-id^="join:"]','[data-cp-id^="stay:"]'])assert.equal(await p.locator(sel+':not(:disabled)').count(),0);
     if(ix===5){await wait('[data-site="wagon"]');assert.match(await p.locator('[data-crew-home]').innerText(),/Po dojeździe/);}
     await shot(tag);continue;
   }
   const k=cp('jobs',act),item=p.locator(k),strip=p.locator('[data-cu-notice]');
   const oracle=W.describe(before,B.preview(before,{type:'jobs'}),act);
   const line=oracle.text;
   assert.equal(await item.getAttribute('data-cu-shift'),line);assert.doesNotMatch(line,/NaN|undefined|null|\{[nh]\}/);
   const consoleGame=cli.create({load:f});
   if(consoleGame.commands().includes('close-report'))consoleGame.step('close-report');
   if(!consoleGame.commands().includes('deck'))consoleGame.step('map');consoleGame.step('deck');
   assert(consoleGame.commands().includes(line.replace(/ +/g,' '))||consoleGame.commands().includes(line),consoleGame.commands().split('\n').find(s=>s.includes(act)));
   const rect=await item.boundingBox();
   await item.hover();assert(await strip.isVisible());assert.equal(await strip.textContent(),line);
   const bar=await strip.boundingBox(),plate=await p.locator('.cu-scene').boundingBox();
   assert(bar.y>=0&&bar.y+bar.height<height&&bar.height<=plate.height*.4,JSON.stringify({bar,plate}));
   await shot(tag+'-preview');await p.mouse.move(2,2);assert(!(await strip.isVisible()));
   await item.focus();assert.equal(await strip.textContent(),line);assert.deepEqual(rect,await item.boundingBox());
   assert.deepEqual(before,B.importSave(JSON.stringify(await save(tag+'after-hover'))));
   await item.press('Enter');
   if(await p.locator('[data-nj=confirm]').first().isVisible())await q.click('[data-nj=confirm]');
   const got=B.importSave(JSON.stringify(await save(tag+'applied'))),plan=B.preview(got,{type:'jobs'});
   assert.deepEqual(plan,oracle.after);assert.equal(got.hour,before.hour);
   if(ix===0){assert.deepEqual(plan.tasks.find(t=>t.id==='teach').workers,['tola','lena']);assert.equal(plan.tasks.find(t=>t.id==='care').reason,'off');}
   if(ix===2)assert.equal(got.maryna,'joined');
   if(ix===3)assert.equal(plan.tasks.find(t=>t.id==='food').reason,'dry');
   await shot(tag+'-result');out.push({act,line,bar});console.log(width,act,Math.round(bar.y),Math.round(bar.height),line);
  }
  assert.deepEqual(q.errors,[]);
 }finally{fs.writeFileSync(path.join(here,String(width),'proof.json'),JSON.stringify(out,null,2));await q.close();}
}
(async()=>{for(const [w,h]of sizes)await inspect(w,h);console.log(here)})().catch(e=>{console.error(e);process.exitCode=1});
