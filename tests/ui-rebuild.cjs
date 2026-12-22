'use strict';
// No fixture is imported as a game outcome. Every click must produce the same
// full campaign JSON as the independent rules replay through the normal bridge.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {disaster}=require('./disaster.cjs');
const app=path.resolve(process.argv[2]||'dist/Najemnicy.html');
const dir=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-replay-'));
const binary=process.env.CHROMIUM||path.resolve('../tmp/browser-tests/chromium');
const width=Number(process.env.NJ_WIDTH||1366),height=Number(process.env.NJ_HEIGHT||768);
fs.mkdirSync(dir,{recursive:true});
let p,browser,fast=false;
const errors=[],events=[];
const wait=sel=>p.locator(sel).first().waitFor({state:'visible',timeout:8700});
const click=sel=>p.locator(sel).first().click({timeout:5100});
const exists=async sel=>await p.locator(sel).count()>0;
const cp=(name,id)=>'[data-cp-action="'+name+'"]'+(id?'[data-cp-id="'+id+'"]':'');
const c=(...args)=>click(cp(...args));
const shot=tag=>p.screenshot({path:path.join(dir,tag+'.png')});
const player=round=>wait('[data-bt-side="player"][data-bt-round="'+round+'"]');
async function save(tag){
  const f=path.join(dir,tag+'.json'),download=p.waitForEvent('download',{timeout:4200});
  await p.keyboard.press('Control+s');await(await download).saveAs(f);
  return JSON.parse(fs.readFileSync(f));
}
async function issue(cmd,stage){
  const {type,id,actor,to,aim,round,offerId}=cmd;
  events.push([stage.label,type,id||actor||'',to||aim||offerId||'']);
  if(type==='hire'){
    if(!await exists(cp('hire',id)))await c('hire-scene');
    await c('hire',id);return;
  }
  if(type==='place'||type==='swap'||type==='repair'){
    if(!await exists(cp('pick-prep',id)))await c('prepare');
    await c('pick-prep',id);
    if(type==='place')await c('slot',String(cmd.slot));
    if(type==='swap')await c('swap-'+cmd.kind,cmd.other);
    if(type==='repair')await c('repair',id);
    return;
  }
  if(type==='travel'){
    await c('travel',cmd.to);
    if(cmd.to==='home'){await wait(cp('services'));await c('services');}
    return;
  }
  if(type==='train'||type==='heal'){await c(type,id);return;}
  if(type==='sell'){await c('sell',cmd.itemId);return;}
  if(type==='buyRation'){
     if(await exists(cp('buy-road-ration',String(cmd.qty)))) {
       await c('buy-road-ration',String(cmd.qty));
     }else{
       if(!await exists(cp('buy-meal')))await c('services');
       assert.equal(await p.locator('[data-cp-unit]').count(),cmd.qty);
       await c('buy-meal');
     }
     return;
  }
  if(type==='trade'){
    if(!await exists(cp('pick-prep',id)))await c('prepare');
    await c('pick-prep',id);await c('trade-armor','coat');return;
  }
  if(type==='closeReport'){
    await c(stage.label==='na-swoim'?'hire-from-report':'close-report');return;
  }
  if(type==='accept'){
    if(await exists(cp('pick-prep'))&&!await exists(cp('map')))await c('services');
    if(await exists(cp('map')))await c('map');
    if(!await exists(cp('accept',offerId)))await c('select-offer',offerId);
    if(['salt-return','sealed-recovery'].includes(offerId))await shot('tablica-'+offerId);
    await c('accept',offerId);return;
  }
  if(type==='tick')return;
  if(type==='begin'){
    await wait(cp('begin'));await c('begin');await player(1);
    if(!fast){await click('[data-nj=speed]');fast=true;}
    await shot('wejscie-'+stage.label);return;
  }
  await player(round);
  if(type==='retreat'){await click('[data-bt=retreat]');await click('[data-nj=confirm]');return;}
  if(!await exists('[data-pick="'+actor+'"][aria-pressed=true]'))await click('[data-pick="'+actor+'"]');
  if(type==='move'||type==='disengage'){await click('[data-hex="'+to+'"]');return;}
  if(type==='attack')await click('[data-hex="'+aim+'"]');
  if(type==='return'){await click('[data-bt="return"][data-trace="'+cmd.trace+'"]');return;}
  if(type==='relay'||type==='handoff'||type==='rescue'){
    await click('[data-bt="'+type+'"][data-id="'+cmd.target+'"]');return;
  }
  await click('[data-bt="'+type+'"]');
}
async function run(){
  const proof=disaster(true);
  browser=await chromium.launch({headless:true,args:['--disable-gpu'],...(fs.existsSync(binary)?{executablePath:binary}:{})});
  const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height}});
  p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  await p.goto(pathToFileURL(app).href);
  await p.locator('#nj-name').fill(proof.start.name);
  await click('.nj-seed summary');if(await exists('#nj-rights'))await p.locator('#nj-rights').uncheck();await p.locator('#nj-seed').fill(String(proof.start.seed));await click('[data-nj=start]');
  for(let stage of proof.stages){
    for(let cmd of stage.orders)await issue(cmd,stage);
    await wait(cp('close-report'));
    const raw=await save(stage.label);
    assert.deepEqual(raw,JSON.parse(stage.save));
    console.log(stage.label,stage.outcome,stage.progress,stage.people,stage.gold);
    await shot('wynik-'+stage.label);
    if(stage.label==='porazka-pomocy'||stage.label==='first-recover'){
      await p.reload();fast=false;await click('[data-nj=resume]');await wait(cp('close-report'));
      assert.deepEqual(await save('wznowienie'),raw);
    }
  }
  await click('[data-nj=ledger]');
  assert.equal(await p.locator('[data-contract]').count(),proof.stages.length);
  const initial=JSON.parse(proof.stages[0].save).state.completed[0];
  await click('[data-contract="'+initial.offerId+'"] summary');
  await wait('[data-contract="'+initial.offerId+'"] table');
  await p.locator('[data-contract="'+initial.offerId+'"]').scrollIntoViewIfNeeded();
  await shot('spis-umow');await p.keyboard.press('Escape');
  assert.deepEqual(await save('po-spisie'),JSON.parse(proof.stages.at(-1).save));

  assert.deepEqual(errors,[]);
  console.log('OK: actual settlements matched independent simulation.',proof.stages.length,dir);
}
run().catch(async e=>{console.error(e,events.slice(-4));if(p)await shot('blad').catch(()=>{});process.exitCode=1;}).finally(async()=>{
  fs.writeFileSync(path.join(dir,'replay.json'),JSON.stringify({width,height,errors,events},null,2)+'\n');await browser?.close();
});

