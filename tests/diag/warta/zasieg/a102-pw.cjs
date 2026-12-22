'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.dirname(path.dirname(path.resolve(process.argv[2]))),{launch}=require(root+'/tests/rider.cjs');
const A=require(root+'/battle/core.cjs'),{create}=require(root+'/tools/cli.cjs');
const {best}=require('./a102-kroki.json');
const dir=path.resolve(process.env.NJ_PROOF||'obrazy');
function stats(p){return p.evaluate(()=>{
 const e=s=>document.querySelector(s),box=n=>{const r=n?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(x=>Math.round(x*100)/100);};
 const hit=n=>{if(!n)return null;const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));};
 const panel=e('.bt-panel'),exp=e('[data-exposure]:not([hidden])'),head=exp||e('[data-reply-prefix]')?.parentElement;
 const inside=(n,host)=>{if(!n||!host)return null;let r=document.createRange();r.selectNodeContents(n);let h=host.getBoundingClientRect();return [...r.getClientRects()].filter(t=>t.width>0).every(t=>t.left>=h.left-1&&t.right<=h.right+1&&t.top>=h.top-1&&t.bottom<=Math.min(h.bottom,panel.getBoundingClientRect().bottom,innerHeight)+1);};
 return {field:box(e('.bt-field')),hex:box(e('[data-hex="B3"] polygon')),gate:e('[data-hex="B3"]')?.getAttribute('aria-label'),
  panel:box(panel), notice:box(head),text:exp?[...exp.children].map(n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()].map(t=>[t.top,t.bottom]);}):null,body:exp?.children[1].innerText||e('[data-reply-body]')?.innerText||'',reach:exp?.children[2].innerText||e('[data-reply-reach]')?.innerText||'',
  fit:exp?[...exp.children].every(n=>inside(n,exp)):inside(e('[data-reply-body]'),panel),guard:hit(e('[data-bt=guard]')),attack:hit(e('[data-bt=attack]')),
  rescue:hit(e('[data-bt=rescue]')),pickup:hit(e('[data-bt=pickup]')),
  sources:[...document.querySelectorAll('.bt-potential')].map(n=>n.dataset.hex)};
});}
const rowD4=require(root+'/tests/diag/ostatni-krok.cjs').run();
const acts=['guard','attack','rescue','pickup','deliver'];
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]]){
  for(const key of (process.env.CASES||'return,long,round').split(',')){
   const x=await launch(path.join(dir,String(width)),{width,height});
   try{
   const v=key==='actions'?{...best.only,step:Infinity,orders:rowD4.orders.slice(1)}:best[key];
   const file=path.join(dir,String(width),key+'.json');fs.writeFileSync(file,typeof v.pre==='string'?v.pre:JSON.stringify(v.pre));
   await x.load(file);
   if(v.begin.houseTrace){await x.c('begin-wheel');await x.wait('[data-bt-side=player]');if(!await x.exists('[data-nj=speed].nj-is-fast'))await x.click('[data-nj=speed]');}else await x.begin();
   const cli=create({load:file,seed:0}), launchLine=cli.commands().split('\n').find(l=>v.begin.houseTrace?/\. begin-wheel :/.test(l):/\. begin :/.test(l));
   if(launchLine)cli.step(launchLine.match(/^\s*(\d+)/)[1]);
   const F=require(root+'/app/flow.cjs');let g=F.transition(F.recover(fs.readFileSync(file,'utf8')),v.begin);
   for(const c of v.orders){
    if(g.battle?.side==='player'){
     const b=g.battle,sel='[data-step="'+b.step+'"][data-bt-side=player]';await x.wait(sel);
     if(key==='actions'&&c.type!=='retreat'){
      if(!await x.exists('[data-pick="'+c.actor+'"][aria-pressed=true]'))await x.click('[data-pick="'+c.actor+'"]');
      if(c.type==='attack')await x.click('[data-hex="'+A.unit(b,c.target).at+'"]');
      if(acts.includes(c.type)){
       const m=await stats(x.p);if(c.type!=='deliver')a.equal(m[c.type],true);if(c.type==='rescue'||c.type==='attack'&&b.step>=35)await x.shot('czynnosc-'+b.step+'-'+c.type);
       console.log(JSON.stringify({width,key,k:b.step,act:c.type,click:m[c.type],guard:m.guard,rescue:m.rescue,pickup:m.pickup}));
      }
     }
     await x.order({...c,aim:c.target&&A.unit(b,c.target).at});
     if(launchLine){
      if(c.type==='retreat'){cli.step('retreat');cli.step('tak');}
      else {
       const dest=c.target?A.unit(b,c.target)?.at:c.to;
       const key=[c.type,c.actor,dest,c.parcel,c.trace].filter(Boolean).join(' ');
       try{cli.step(key);}catch(e){throw Error(key+'\n'+cli.commands(),{cause:e});}
      }
     }
    }
    g=F.transition(g,c);
   }
   if(key==='actions'){await x.wait('.cp-result');continue;}
   await x.wait('[data-step="'+v.step+'"][data-bt-side=player]');
   if(!await x.exists('[data-pick="'+v.cmd.actor+'"][aria-pressed=true]'))await x.click('[data-pick="'+v.cmd.actor+'"]');
   const sel=v.cmd.type==='return'?'[data-arrow="'+v.cmd.trace+'"]':'[data-hex="'+v.cmd.to+'"]';
   const before=await stats(x.p), el=x.first(sel);
   await el.hover();const mouse=await stats(x.p);await x.shot(key+'-mysz');
   await x.p.mouse.move(10,10);await el.focus();const keyboard=await stats(x.p);await x.shot(key+'-klaw');
   let cliHint=null;if(launchLine){
    if(cli.commands().includes('. pick '+v.cmd.actor+' :'))cli.step('pick '+v.cmd.actor);
    const s=cli.show();cliHint=[s,cli.step('?'+v.cmd.to),cli.commands()].join('\n').split('\n').filter(l=>l.includes(v.got.body)||v.got.reach&&l.includes(v.got.reach));
   }
   const rescueCopy=key==='return'?await x.p.locator('.bt-instruction').innerText():null;
   const hint=await el.getAttribute('aria-label'), detail=await el.getAttribute('data-hint');
   const returnTitle=key==='return'?await x.first('[data-bt=return][data-trace="'+v.cmd.trace+'"]').getAttribute('title'):null;
   console.log(JSON.stringify({width,key,id:v.id,step:v.step,expect:v.got,rescueCopy,before,mouse,keyboard,cliHint,hint,detail,returnTitle}));
   a.deepEqual(mouse.field,before.field);a.deepEqual(keyboard.hex,before.hex);
   a.equal(mouse.body,v.got.body);a.equal(keyboard.body,v.got.body);a.equal(mouse.reach,v.got.reach);a.equal(keyboard.reach,v.got.reach);
   a.deepEqual(mouse.sources.slice().sort(),[...new Set(v.got.sources.map(s=>s.at))].sort());
   a(mouse.guard&&keyboard.guard);
   if(process.env.EXPECT_FIXED==='1'){
    a(mouse.fit&&keyboard.fit,JSON.stringify({key,width,mouse,keyboard}));
    if(key==='return'){
     a(hint.includes(v.got.detail),hint);a(returnTitle.includes(v.got.detail),returnTitle);
     a.match(rescueCopy,/Wskaż wroga, osłoń się lub ratuj/);
     for(const c of ['guard','rescue']){a(mouse[c]&&keyboard[c]);await x.first('[data-bt='+c+']').click({trial:true});}
     a(cliHint.some(line=>line.includes('return '+v.cmd.trace)&&line.includes(v.got.detail)),String(cliHint));
    }
   }
   await el.press('Enter');await x.p.waitForFunction(k=>document.querySelector('[data-step]')?.dataset.step!==String(k),v.step,{timeout:3500});
   }catch(e){console.error(width,key,e.message,await x.p.locator('body').innerText().then(s=>s.slice(0,600)));process.exitCode=1;await x.shot(key+'-blad');}finally{await x.close();}
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
