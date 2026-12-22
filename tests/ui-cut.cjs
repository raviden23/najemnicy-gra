'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'),{launch}=require('./rider.cjs'),cli=require('../tools/cli.cjs');
const here=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-cut-'));
const files=path.join(__dirname,'fixtures','cut');
const sizes=process.env.NJ_SMALL?[[1280,720]]:[[1280,720],[1152,648],[1366,768],[1920,1080]];
async function inspect(width,height){
 const q=await launch(path.join(here,String(width)),{width,height}),{p,c,cp,wait,save,shot}=q;
 const out=[];
 try{
  let first=true;
  for(const name of fs.readdirSync(files).sort().filter(f=>f.endsWith('.json'))){
   const f=path.join(files,name),tag=name.substring(0,2);
   if(first)await q.load(f);else{
     await p.locator('#nj-file').setInputFiles(f);
     await q.click('[data-nj=confirm]');await wait('[data-cp-scene]');
   }
   first=false;
   if(await q.exists(cp('close-report')))await c('close-report');
   if(!(await q.exists(cp('deck'))))await c('map');await c('deck');await wait('[data-crew-home]');
   await p.evaluate(()=>document.fonts.ready);await shot(tag);
   const facts=await p.evaluate(()=>{
    const el=document.querySelector('[data-crew-home]'), box=el.closest('.cp-main').getBoundingClientRect();
    const br=x=>x.getBoundingClientRect();
    const fields=[...el.querySelectorAll('[data-site]')].map(x=>x.innerText.replace(/\n/g,' / '));
    return {site:fields,who:[...el.querySelectorAll('[data-scene-worker]')].map(x=>x.dataset.sceneWorker),
     bottom:Math.ceil(br(el).bottom-box.bottom),over:Math.max(document.body.scrollWidth-innerWidth,el.scrollWidth-el.clientWidth),
     clipped:[...el.querySelectorAll('button,article,small,.cu-site')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText.slice(0,24)),
     below:[...el.querySelectorAll('button')].filter(x=>br(x).bottom>box.bottom+1).map(x=>x.innerText)};
   });out.push({tag,...facts});
   console.log(width,tag,facts.bottom,facts.over,facts.clipped.join('|'),facts.below.join('|'));
   const game=B.importSave(fs.readFileSync(f,'utf8'));
   const a=B.preview(game,{type:'jobs'});
   assert.deepEqual(facts.who.sort(),a.people.map(o=>o.id).sort());
   const consoleGame=cli.create({load:f});
   if(consoleGame.commands().includes('close-report'))consoleGame.step('close-report');
   if(!consoleGame.commands().includes('deck'))consoleGame.step('map');consoleGame.step('deck');
   const body=consoleGame.show();
   fs.writeFileSync(path.join(here,String(width),tag+'.txt'),body);
   assert(!/NaN|undefined/.test(body));
   if(tag==='02'){
    await q.click('[data-nj=step]');await shot('partia');
    const data=await save('partia');
    const aft=B.importSave(JSON.stringify(data));
    assert.equal(aft.hour,game.hour+1);
    assert.equal(aft.home.stock.food,game.home.stock.food+3);
   }
  }
 }finally{fs.writeFileSync(path.join(here,String(width),'metrics.json'),JSON.stringify(out,null,2));await q.close();}
}
(async()=>{for(const [w,h]of sizes)await inspect(w,h);console.log(here)})().catch(e=>{console.error(e);process.exitCode=1});
