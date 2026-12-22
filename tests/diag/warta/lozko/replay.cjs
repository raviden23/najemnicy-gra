'use strict';
// node replay.cjs <09 sources> <output dir>; NJ_WIDTH and NJ_HEIGHT choose the viewport.
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]),out=p.resolve(process.argv[3]||'warta-ui');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),S=require(root+'/platform/schedule.cjs'),CLI=require(root+'/tools/cli.cjs'),{launch,cp}=require(root+'/tests/rider.cjs');
process.argv[2]=p.join(root,'dist','Najemnicy.html');
const fixture=k=>p.join(__dirname,k+'.json'),read=k=>fs.readFileSync(fixture(k),'utf8');
function model(k){let g=F.recover(read(k));return {get c(){return g.campaign},go(type,opts){g=F.transition(g,{type,...opts});},until(h){while(g.campaign.hour<h)this.go(g.campaign.paused?'waitHour':'tick',g.campaign.paused?{}:{hours:1});}}}
function snap(t,n){const q=B.preview(t.c,{type:'jobs'});const f=p.join(out,n+'.json');fs.writeFileSync(f,B.exportSave(t.c));return {f,h:t.c.hour,pause:t.c.paused,workers:q.people.map(u=>[u.id,u.job,u.target]),care:t.c.home.jobs.care,change:S.compare(t.c,'south',{}).base.change};}
(async()=>{
 fs.mkdirSync(out,{recursive:true});const cases=[];
 const x=model('h43');
 const f=S.compare(x.c,'south',{}).alt.change;a.deepEqual([f.at,f.by,f.next,f.patient,f.progress],[55,'Tola','Olin','Lena',6]);
 x.go('houseCollect');x.go('moveHome',{to:'south',pause:true});x.go('travel',{to:'south'});x.until(49);
 cases.push(['49',snap(x,'h49')]);x.until(55);
 a.deepEqual(JSON.parse(B.exportSave(x.c)),JSON.parse(read('default-spotkanie')));
 cases.push(['55',snap(x,'h55')]);
 const z=model('h43');z.go('houseCollect');z.go('moveHome',{to:'south',pause:true});z.go('travel',{to:'south'});z.until(50);a.equal(z.c.home.jobs.care.lena,1);z.go('priority',{job:'care',level:0});cases.push(['off',snap(z,'h50-off')]);z.until(55);a.equal(z.c.roster.lena.hp,8);a.equal(z.c.home.jobs.care.lena,1);
 for(const k of ['h14','h15']){
  const y=model(k);y.go('houseRefuel');
  if(k==='h15')y.go('hire',{id:'runa'});
  for(const stay of k==='h14'?['lena','ira']:['lena','ira','miran'])y.go('swapHome',{stay});
  y.go('moveHome',{to:'mill',pause:true});y.go('travel',{to:'mill'});const end=k==='h14'?22:23;y.until(end-1);cases.push([k+'-ride',snap(y,k+'-ride')]);y.until(end);cases.push([k+'-arrive',snap(y,k+'-arrive')]);
 }
 for(const [key,file] of [['43',{f:fixture('h43')}],...cases,['journey',{f:fixture('h43')}],['join',{f:fixture('default-spotkanie')}],['wait',{f:fixture('default-spotkanie')}]]){
  if(process.env.ONLY&&!process.env.ONLY.split(',').includes(key))continue;
  const dir=p.join(out,key),t=await launch(dir),cli=CLI.create({load:file.f}),actions=[];
  const text=async s=>await t.exists(s)?await t.first(s).innerText():null;
  const hit=async s=>t.first(s).evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}});
  const geom=async(needle)=>t.p.evaluate(s=>{
   const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),result=[];
   for(let q;(q=w.nextNode());){
    if(q.parentElement.closest("script,style,template"))continue;
    const i=q.textContent.indexOf(s);if(i<0)continue;
    const e=q.parentElement,range=new Range();range.setStart(q,i);range.setEnd(q,i+s.length);
    const pts=[];
    const rect=r=>[r.left,r.top,r.right,r.bottom].map(v=>Math.round(v*10)/10);
    for(const r of range.getClientRects())for(const fx of [.04,.50,.96]){
      const x=r.left+r.width*fx,y=r.top+r.height/2,at=document.elementFromPoint(x,y);
      pts.push([Math.round(x),Math.round(y),!!at&&e.contains(at)]);
    }
    const ancestors=[];for(let a=e;a;a=a.parentElement){const c=getComputedStyle(a);if([c.overflowY,c.overflowX].some(x=>/auto|hidden|scroll|clip/.test(x)))ancestors.push({element:a.className,rect:rect(a.getBoundingClientRect()),scrolled:a.scrollTop,client:a.clientHeight,extent:a.scrollHeight})}
    result.push({text:q.textContent,tag:e.tagName,cls:e.className,rects:[...range.getClientRects()].map(rect),pts,all:pts.length>0&&pts.every(v=>v[2]),ancestors,viewport:[innerWidth,innerHeight],scroll:scrollY});
   }return result;
  },needle);
  const run=async(name,id='')=>{const s=cp(name,id),el=t.first(s);await el.waitFor({state:'visible'});const before=await hit(s);if(!before.hit)await el.scrollIntoViewIfNeeded();a((await hit(s)).hit);await el.click();cli.step(name+(id?' '+id:''));actions.push([name,id,before]);if(await t.first('[data-nj=confirm]').isVisible()){await t.click('[data-nj=confirm]');cli.step('tak');actions.push(['tak']);}};
  const compare=async(tag)=>{const state=await t.save(tag),fp=p.join(dir,tag+'-cli.json');cli.step('zapisz '+fp);a.deepEqual(state,JSON.parse(fs.readFileSync(fp)));return state.state;};
  const pane=key==='join'||key==='wait'||key==='55'||key.endsWith('arrive')?'deck':'house-route';let ui,other,clicks={};
  try {
   await t.load(file.f);await run(pane);
   if(key==='43')await run('house-target','south');
   const sel=pane==='deck'?'[data-crew-home]':'[data-nj-plan]';
   ui=await text(sel);const cliBefore=cli.step('stan');await t.shot('scena');
   const wording={};
   const geometry={};
   if(['43','49'].includes(key)){
    geometry.debt=await geom('Dług wzrośnie'); geometry.tola=await geom('Tola → Olin'); geometry.lena=await geom('Lena czeka'); geometry.split=await geom('6/8'); geometry.row=await geom('Paliwo'); geometry.note=await geom('Za 12 h');
   }
   if(key==='55'){geometry.tola=await geom('leczy'); geometry.lena=await geom('Lena'); geometry.split=await geom('6/8'); geometry.road=await geom('W drodze: Olin → Lena');}
   const geometric={geometry};
   for(const k of ['43','49','off','h14-ride','h15-ride']){
    if(key!==k)continue;
    const expl=t.first('[data-nj-plan]');
    wording.raw=await expl.textContent();
    wording.visible=await expl.innerText();
    if(['43','49'].includes(key)){
     a.match(wording.raw,/Tola\s*→\s*Olin.*Lena czeka \(6\/8\)/);
     a.match(cliBefore,/Lena czeka \(6\/8\)/);
    }
    if(key==='off'){a(!/Lena czeka/.test(wording.raw));a.match(wording.raw,/przerw|wstrzyman|odłożon/i);}
   }
   if(key==='43'){
    clicks.send=await hit(cp('move-house-paused','south'));
    geometry.grid=await t.p.locator('.ps-grid :is(th,td)').evaluateAll(nodes=>nodes.map(e=>{
     const r=new Range();r.selectNodeContents(e);const b=r.getBoundingClientRect(),hits=[.1,.5,.9].map(f=>e.contains(document.elementFromPoint(b.left+b.width*f,b.top+b.height/2)));
     return {label:e.textContent,top:b.top,bottom:b.bottom,hits};
    }));
    const panel=t.first('[data-nj-plan]');
    if(geometry.note.some(x=>!x.all)){
     await panel.locator('small').filter({hasText:'Za 12 h'}).scrollIntoViewIfNeeded();
     geometry.noteAfterScroll=await geom('Za 12 h');
     await t.shot('ograniczenie-po-przewinieciu');
    }
   }
   if(key==='55'){
    clicks.join=await hit(cp('jobs','join:olin'));clicks.wait=await hit(cp('jobs','wait:65'));
    a(clicks.join.hit&&clicks.wait.hit);
    wording.misleadingRide=/W drodze:\s*Olin\s*→\s*Lena/.test(ui);
    wording.preservedShown=/6\/8/.test(ui);
    a.match(ui,/Koniec opieki: 63/);a.match(ui,/Pełnia sił: 65/);
   }
   if(key==='49'){
    const c=await compare('49');a(c.home.travel);
    other={pause:c.paused,walk:c.travel,ride:c.home.travel};
    await run('pause');
    other.live=await t.p.locator(cp('pause')).first().innerText();
    other.liveCLI=cli.step('stan').split('\n').filter(l=>/w ruchu|wznow|czeka \(6\/8\)|pauza|zatrzymaj/i.test(l)).slice(0,4);
    other.liveStep=await t.first('[data-nj=step]').isVisible();
    a(!other.liveStep);
    await t.shot('po-wznowieniu');
   }
   if(key.startsWith('h14'))a(!/czeka \([0-9]+\/8\)/.test(ui));
   if(key==='h15-arrive')a.match(ui,/Tola[\s\S]*Lena/);
   if(key==='journey'){
    await run('deck');await run('house-collect');await run('map');
    await run('house-route');await run('house-target','south');await run('move-house-paused','south');
    await run('contracts-tab');await run('select-offer','southern-ford');await run('travel','south');
    cli.step('dojazd');await t.wait('[data-nj=step]');const first=await compare('h49-faktyczny');a.equal(first.hour,49);
    a(first.paused&&first.home.travel&&!first.travel);await run('house-route');geometry.h49=await geom('Lena czeka');await t.shot('h49-faktyczny');
    await run('pause');cli.step('dojazd');await t.wait('[data-nj=step]');const c=await compare('h55-faktyczny');a.equal(c.hour,55);a.deepEqual(c,JSON.parse(read('default-spotkanie')).state);
    await run('deck');geometry.h55=await geom('Lena czeka');await t.shot('h55-faktyczny');
    await run('map');await run('house-route');await run('house-target','ford');
    wording.planPoPrzyjezdzie=await t.first('[data-nj-plan]').textContent();
    wording.rolaPoPrzyjezdzie=await text('[data-cp-scene]');await t.shot('h55-inny-cel');
   }
   if(key==='join'){await run('jobs','join:olin');const c=await compare('join');a(B.living(c).some(u=>u.id==='olin'));a.match(await text('[data-crew-home]'),/57/);}
   if(key==='wait'){await run('jobs','wait:65');cli.step('dojazd');await t.wait('[data-nj=step]');const c=await compare('wait');a.equal(c.hour,65);a.equal(c.home.stock.food,6);await run('house-collect');const y=await compare('collect');a.equal(y.rations,8);a.equal(y.home.stock.food,0);}
   if(['43','49'].includes(key)){
    for(const field of ['tola','lena','split'])a(geometry[field].some(x=>x.all),key+' / '+field);
   }
   if(key==='43'){
    a(clicks.send.hit);a(geometry.grid.every(x=>x.hits.every(Boolean)));
    a(geometry.grid.some(x=>x.label==='Miran · PŻ'));
    a(geometry.debt.some(x=>x.all));
   }
   if(key==='55'){a(geometry.split.some(x=>x.all));a(!wording.misleadingRide&&wording.preservedShown);}
   console.log(JSON.stringify({key,ui,clicks,wording,actions,ok:true}));
  }catch(e){await t.shot('blad');console.log(JSON.stringify({key,model:file,ui,error:e.stack,actions,body:(await t.p.locator('body').innerText()).slice(-2500)}));process.exitCode=1;}
  finally{await t.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
