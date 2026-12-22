'use strict';
// 07b: public UI acceptance on two authentic states reconstructed from D6.
// Historical 07a is separate, with its own controls and its original coordinates.
const a=require('node:assert/strict'),p=require('node:path'),fs=require('node:fs'),os=require('node:os');
const A=require('../battle/core.cjs'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),R=require('../battle/reply.cjs');
const {launch,cp}=require('./rider.cjs');
const base=process.env.NJ_PROOF||fs.mkdtempSync(p.join(os.tmpdir(),'nj-szyk-'));
fs.mkdirSync(base,{recursive:true});
const dir=p.join(__dirname,'diag/przystan/D6'),path=n=>p.join(dir,n+'.json');
let g=F.recover(fs.readFileSync(path('stan'),'utf8'));
const save=n=>{const f=p.join(base,n+'.json');fs.writeFileSync(f,B.exportSave(g.campaign));return f;};
let file,out,pre,dock;const play=[];
for(const c of require(path('D6-pelne-rozkazy'))){
 if(c.type==='place')file=save('szyk-38');
 if(c.type==='begin'){pre=save('trakt-49');a.deepEqual(g.campaign,B.importSave(fs.readFileSync(path('D6-pre'),'utf8')));}
 const b=g.battle;
 if(b?.side==='enemy')a.deepEqual(A.choose(b),c);
 if(b?.side==='player')play.push({...c,...(c.target?{aim:A.unit(b,c.target).at}:{}),round:b.round,b});
 g=F.transition(g,c);
 if(c.type==='place')out=g.campaign;
 if(c.type==='fieldJoin'&&c.id==='olin')dock=save('czekaj-30');
}
a.deepEqual(g.campaign,B.importSave(fs.readFileSync(path('D6-po'),'utf8')));
async function test(width,height){
 const q=await launch(p.join(base,String(width)),{width,height}),{p:page,c,first,shot,exists}=q;
 const fit=async s=>{
   await q.wait(s);
   const m=await first(s).evaluate(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.right,r.bottom,e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];});
   a(m[0]>=0&&m[1]>=0&&m[2]<=width&&m[3]<=height&&m[4],s+' '+m);return m.slice(0,4);
 };
 const reopen=async f=>{await first('#nj-file').setInputFiles(p.resolve(f));await q.click('[data-nj=confirm]');await q.wait('[data-cp-scene]');};
 try{
  await q.load(dock);await c('deck');
  const w=cp('jobs','wait:38');
  await fit(w);a.match(await first(w).innerText(),/Ira.*Lena/s);await shot('01-pauza');
  await reopen(file);await c('prepare');await fit(cp('pick-prep','olin'));a(!await exists('.cp-roster'));await shot('02-szyk');
  await c('pick-prep','olin');await fit(cp('services'));await fit(cp('map'));
  for(let i=0;i<8;i++)await fit(cp('slot',String(i)));
  await c('slot','4');a.match(await first('[data-cp-current-slot]').innerText(),/Tył 1/);
  a.equal(await first('.cp-prep').evaluate(e=>e.scrollTop),0);a.deepEqual((await q.save('po-ustawieniu')).state,out);await shot('03-olin');
  await reopen(pre);await q.begin();await q.click('[data-pick="olin"]');
  a.match(await first('.bt-goal-head').innerText(),/Otwórz drogę uchodźcom/);
  const origin=await fit('[data-bt="guard"]');
  const b=play[0].b;
  const checks=[];
  for(const to of ['C3','B2']){
    const slot=first('[data-hex="'+to+'"]'),move=A.legal(b).find(x=>x.actor==='olin'&&x.type==='move'&&x.to===to);
    const r=R.line(b,move),after=A.dispatch(b,move);
    const targets=A.legal(after).filter(x=>x.type==='attack').map(x=>A.unit(after,x.target).at);
    if(to==='C3')await slot.hover();else{await page.mouse.move(2,2);await slot.focus();}
    const current=await first('[data-reply-body]').innerText(), label=await first('[data-reply-reach]').innerText();
    a.equal(current,r.body);a.equal(await first('[data-reply-prefix]').innerText(),r.prefix);
    if(targets.length)a.equal(label,'Zamiast osłony: atak na '+targets.join(', '));else a.match(label,/nie masz celu/);
    a.deepEqual(await fit('[data-bt="guard"]'),origin);
    a(await first('[data-reply-reach]').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1));
    await shot('04-'+to);checks.push([to,current,label]);
  }
  for(const {b,...cmd} of play)await q.order(cmd);
  await q.wait('[data-cp-scene="report"]');a.deepEqual((await q.save('raport')).state,g.campaign);await shot('05-raport');
  console.log(width,checks,'h'+g.campaign.hour,g.campaign.gold,g.campaign.rations,play.length);
 }catch(e){await shot('problem');console.log(q.errors);throw e;}finally{await q.close();}
}
(async()=>{await test(1152,648);await test(1280,720);})().catch(e=>{console.error(e);process.exitCode=1;});
