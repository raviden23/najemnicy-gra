'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{launch}=require('./rider.cjs');
const pl=require('../app/pl.json');
const out=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-title-'));
const url=pathToFileURL(path.resolve(process.argv[2]||'dist/Najemnicy.html')).href;
async function run(width,height,mode){
  const q=await launch(path.join(out,String(width)),{width,height});
  const {p,click,c,wait,cp,exists,save,shot}=q;
  const rect=async label=>{
    const metrics=await p.locator('body').evaluate(b=>{
      const e=b.querySelector('[data-nj=start]').getBoundingClientRect();
      return [Math.round(e.bottom),innerHeight,b.scrollWidth-innerWidth,Math.max(0,document.documentElement.scrollHeight-innerHeight)];
    });
    console.log(width,label,...metrics);
    await shot(label);
    assert(metrics[0]<=metrics[1]);assert(metrics[2]<=0);
  };
  try{
   await p.goto(url);
   await wait('#nj-name');await rect('start');
   await click('.nj-seed>summary');await p.locator('#nj-seed').fill('246013');
   await p.locator('input[name=homeMode][value='+mode+']').check();await rect('zasady');
   assert(!await exists('#nj-growth'));
   await click('[data-nj=start]');await wait(cp('hire','ira'));
   await c('hire','ira');const first=await save('werbunek');
   assert.equal(first.state.home.mode,mode);assert(first.state.home.jobs);
   await click('[data-nj=help]');await click('[data-nj=guide-team]');
   assert((await p.locator('.nj-inside').innerText()).includes(pl.crewTeam));
   await shot('pomoc');await p.keyboard.press('Escape');
   await p.reload();await wait('[data-nj=resume]');
   assert((await p.locator('.nj-resume').innerText()).includes(pl.homeMode[mode]));
   await click('.nj-new>summary');await click('.nj-seed>summary');
   await rect('kolejna');
   await p.reload();await click('[data-nj=resume]');await wait(cp('hire-scene'));await c('hire-scene');await wait(cp('hire','olin'));
   const b=await save('powrot');assert.deepEqual(first,b);
  }catch(e){await shot('blad');throw e;}
  finally{await q.close();}
}
(async()=>{for(const args of [[1280,720,'mobile'],[1366,768,'fixed'],[1920,1080,'mobile'],[1152,648,'mobile']])await run(...args);})()
  .catch(e=>{console.error(e);process.exitCode=1;});

