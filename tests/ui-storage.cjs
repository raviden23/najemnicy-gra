'use strict';
// Browser-only acceptance of the save shell. This test does not edit the running campaign.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const binary=process.env.CHROMIUM||path.resolve('../tmp/browser-tests/chromium');
const html=path.resolve(process.argv[2]||'dist/Najemnicy.html');
const dir=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-shell-'));
fs.mkdirSync(dir,{recursive:true});
const url=pathToFileURL(html).href;
const errors=[];
let browser,p,q;
const wait=(page,s)=>page.locator(s).first().waitFor({state:'visible',timeout:6600});
const click=(page,s)=>page.locator(s).first().click({timeout:5000});
const cp=(act,id)=>'[data-cp-action="'+act+'"]'+(id?'[data-cp-id="'+id+'"]':'');
const shot=(page,n)=>page.screenshot({path:path.join(dir,n+'.png')});
async function save(page,tag){
  const event=page.waitForEvent('download',{timeout:5000});
  await page.keyboard.press('Control+s');
  const file=path.join(dir,tag+'.json');await(await event).saveAs(file);
  return JSON.parse(fs.readFileSync(file)).state;
}
async function page(c){
  const t=await c.newPage();t.on('pageerror',e=>errors.push(e.message));t.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  await t.goto(url);return t;
}
async function run(){
  browser=await chromium.launch({args:['--disable-gpu'],headless:true,...(fs.existsSync(binary)?{executablePath:binary}:{})});
  const c=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:720}});
  p=await page(c);await click(p,'[data-nj=help]');await wait(p,'[data-nj=guide-world]');
  await click(p,'[data-nj=guide-gear]');
  assert.equal(await p.locator('.nj-spec').count(),2);await shot(p,'01-poradnik');
  await click(p,'[data-nj=guide-team]');await click(p,'.nj-inside details>summary');
  assert.match(await p.locator('.nj-inside').innerText(),/Wolna ręka/);
  await p.keyboard.press('Escape');await click(p,'[data-nj=credits]');
  assert.equal(await p.locator('.nj-inside details').count(),3);await p.keyboard.press('Escape');
  const name='Wóz „Łódź” & <bras> "4"';
  await p.locator('#nj-name').fill(name);
  await click(p,'.nj-seed>summary');await p.locator('#nj-seed').fill('246013');
  await click(p,'[data-nj=start]');await wait(p,cp('hire','ira'));
  assert.equal(await p.locator('bras').count(),0);
  assert.equal((await save(p,'poczatek')).name,name);
  q=await page(c);await click(q,'[data-nj=resume]');await wait(q,cp('hire','ira'));
  await p.bringToFront();await click(p,cp('hire','ira'));await wait(q,'.nj-save-warning');
  await q.bringToFront();await click(q,cp('hire','olin'));
  await click(q,'[data-nj=manage]');
  assert.match(await q.locator('#nj-dialog').innerText(),/innym oknie/);
  await q.keyboard.press('Escape');const stale=await save(q,'druga-karta');
  assert(stale.roster.olin&&!stale.roster.ira);await q.close();
  await p.bringToFront();await p.reload();await click(p,'[data-nj=resume]');
  const fresh=await save(p,'przywrocony');assert(fresh.roster.ira&&!fresh.roster.olin);
  if(await p.locator(cp('map')).count())await click(p,cp('map'));
  await wait(p,cp('accept','first-ford'));await shot(p,'02-region');
  await click(p,cp('accept','first-ford'));await wait(p,cp('pause'));
  await click(p,'[data-nj=help]');
  const before=await p.locator('.nj-view').innerText();
  // Deliberately wait through multiple travel ticks: an open modal must freeze time.
  await p.waitForTimeout(1200);
  assert.equal(await p.locator('.nj-view').innerText(),before);
  await p.keyboard.press('Escape');
  const moving=await save(p,'w-drodze');
  assert(moving.travel&&!moving.paused);
  await click(p,'[data-nj=manage]');await click(p,'[data-nj=exit]');
  await click(p,'[data-nj=resume]');await wait(p,cp('pause'));
  const inPlace=await save(p,'wznowiony-bez-restartu');
  assert(inPlace.paused);assert.equal(inPlace.hour,moving.hour);
  await p.reload();await click(p,'[data-nj=resume]');await wait(p,cp('pause'));
  const frozen=await save(p,'wznowiony-marsz');assert(frozen.paused);
  assert.equal(frozen.hour,moving.hour);
  await click(p,cp('pause'));await wait(p,cp('begin'));await click(p,cp('begin'));
  await wait(p,'[data-bt-side=player]');
  await click(p,'[data-hex=D3]');await click(p,'[data-bt=guard]');await click(p,'[data-nj=help]');
  assert.equal(await p.locator('[data-nj=guide-battle]').getAttribute('aria-pressed'),'true');
  const board=await p.locator('.nj-view').innerText();
  await p.waitForTimeout(1130);
  assert.equal(await p.locator('.nj-view').innerText(),board);await p.keyboard.press('Escape');
  await wait(p,'[data-bt-side=player]');await click(p,'[data-nj=manage]');await click(p,'[data-nj=exit]');
  await click(p,'[data-nj=confirm]');await click(p,'[data-nj=resume]');await wait(p,cp('begin'));
  const restored=await save(p,'po-anulowanej-walce');assert.deepEqual(restored.completed,[]);assert(restored.undertaking);
  assert.deepEqual(errors,[]);console.log('OK: escaped naming, multi-tab separation, help, data, pause, persisted travel, modal AI, pre-battle restoration.',dir);
}
run().catch(async e=>{console.error(e);if(p)await shot(p,'blad').catch(()=>{});process.exitCode=1;}).finally(async()=>{await browser?.close();});
