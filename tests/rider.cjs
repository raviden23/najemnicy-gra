'use strict';
// Browser acceptance driver for local builds. Uses the public UI and exports only.
const pw=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const cp=(name,id)=>'[data-cp-action="'+name+'"]'+(id?'[data-cp-id="'+id+'"]':'');
async function launch(dir,opts={}){
 fs.mkdirSync(dir,{recursive:true});
 const file=path.resolve(process.argv[2]||'dist/Najemnicy.html'), binary=process.env.CHROMIUM||path.resolve('../tmp/browser-tests/chromium');
 const width=Number(process.env.NJ_WIDTH||opts.width||1280), height=Number(process.env.NJ_HEIGHT||opts.height||720);
 const browser=await pw.chromium.launch({headless:true,args:['--disable-gpu'],...(fs.existsSync(binary)?{executablePath:binary}:{})});
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height}});
 const p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(9400);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
 const first=s=>p.locator(s).first(),wait=s=>first(s).waitFor({state:'visible'}),click=s=>first(s).click();
 const exists=async s=>await p.locator(s).count()>0;
 const c=(...a)=>click(cp(...a));
 const shot=tag=>p.screenshot({path:path.join(dir,tag+'.png')});
 const player=r=>wait('[data-bt-side="player"]'+(r?'[data-bt-round="'+r+'"]':''));
 async function save(tag){
  const f=path.join(dir,tag+'.json'),d=p.waitForEvent('download',{timeout:4600});
  await p.keyboard.press('Control+s');await(await d).saveAs(f);return JSON.parse(fs.readFileSync(f));
 }
 async function start(data){
  await p.goto(pathToFileURL(file).href);await wait('#nj-name');
  await p.locator('#nj-name').fill(data.name);
  if(data.homeMode)await p.locator('input[name=homeMode][value='+data.homeMode+']').check();
  await shot('tytul');await click('.nj-seed summary');
  if(data.growth&&await exists('#nj-growth'))await p.locator('#nj-growth').selectOption(data.growth);
  if(await exists('#nj-rights'))await p.locator('#nj-rights').setChecked(!!data.stewardship);
  await p.locator('#nj-seed').fill(String(data.seed));await click('[data-nj=start]');
  await wait(cp('hire'));
 }
 async function resume(){
  await p.reload();await click('[data-nj=resume]');await wait('[data-cp-scene]');
 }
 async function load(f){await p.goto(pathToFileURL(file).href);await first('#nj-file').setInputFiles(path.resolve(f));await wait('[data-cp-scene]');}
 async function begin(){
  await c('begin');await player(1);
  if(!await exists('[data-nj=speed].nj-is-fast'))await click('[data-nj=speed]');
 }
 async function order(cmd){
  const {type,actor,to,round}=cmd;
  await player(round);
  if(type==='retreat'){await click('[data-bt=retreat]');await click('[data-nj=confirm]');return;}
  if(!await exists('[data-pick="'+actor+'"][aria-pressed=true]'))await click('[data-pick="'+actor+'"]');
  if(type==='pasteMove')await click('[data-bt=paste-toggle]');
  if(['move','disengage','pasteMove'].includes(type))return click('[data-hex="'+to+'"]');
  if(type==='attack')await click('[data-hex="'+cmd.aim+'"]');
  let s='[data-bt="'+type+'"]';
  if(type==='pickup')s+='[data-parcel="'+cmd.parcel+'"]';
  if(type==='return')s+='[data-trace="'+cmd.trace+'"]';
  if(['relay','handoff','rescue','relieve'].includes(type))s+='[data-id="'+cmd.target+'"]';
  return click(s);
 }
 async function close(){await browser.close();assert.deepEqual(errors,[]);}
 return {p,errors,first,cp,c,wait,click,exists,shot,save,start,resume,load,order,begin,close};
}
module.exports={launch,cp};

