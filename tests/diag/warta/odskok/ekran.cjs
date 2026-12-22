'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {launch}=require('../../../rider.cjs'),{start,play}=require('./replay.cjs');
const dir=path.resolve(process.argv[3]||'odskok-d8');
const {turns,risks,save}=play();
async function run(width){
 const d=path.join(dir,''+width),h=await launch(d,{width,height:width*9/16}),{p,first}=h;
 const rect=async s=>first(s).evaluate(n=>{const r=n.getBoundingClientRect();return [Math.round((r.left+r.right)*50),Math.round((r.top+r.bottom)*50),document.querySelector('.bt-grid').getBoundingClientRect().toJSON()];});
 const status=()=>p.evaluate(()=>{
  const q=document.querySelector('[data-exposure]'),a=q.getBoundingClientRect();
  const seen=[...q.children].map(u=>{const r=u.getBoundingClientRect();return r.top>=a.top&&r.bottom<=Math.min(a.bottom,innerHeight)&&u.scrollWidth<=u.clientWidth;});
  return {seen,text:q.innerText,marked:[...document.querySelectorAll('.bt-potential')].map(x=>x.dataset.hex), hint:document.querySelector('.bt-tip').innerText};
 });
 try{
  await h.load(start);await h.begin();
  for(const c of turns){
   if(c.k===0){await first('[data-hex=C4]').hover();await h.shot('16a');}
   if(c.k===1){await h.shot('16b');}
   if(c.k===17){
    await h.wait('[data-bt-side="player"][data-bt-round="3"]');
    if(!await h.exists('[data-pick="lena"][aria-pressed=true]'))await h.click('[data-pick=lena]');
    const arrow=first('[data-arrow="trace:10"]'),button=first('[data-trace="trace:10"]');
    for(const u of [arrow,button]){
     await p.mouse.move(1,1);await u.focus();
     const focus=await status();await u.hover();const mouse=await status();
     assert.deepEqual(focus.marked,mouse.marked);
     assert(focus.seen.every(Boolean));assert(mouse.seen.every(Boolean));
     assert(focus.text.includes('Mogą dosięgnąć: Osad, Rynka, Klin'));
     assert(mouse.text.includes('Klin idzie na C3, podnosi pakunek'));
     assert(await first('[data-exposure] small').evaluate(n=>{
       const r=n.getBoundingClientRect(),clip=n.closest('.bt-panel').getBoundingClientRect();
       return r.bottom<=clip.bottom&&r.top>=clip.top;
     }));
    }
    await h.shot('26a');await p.mouse.move(1,1);await p.keyboard.press('Tab');await h.shot('26b');
   }
   if(c.k===9){
    await h.wait('[data-bt-side="player"][data-bt-round="2"]');
    if(!await h.exists('[data-pick="ira"][aria-pressed=true]'))await h.click('[data-pick=ira]');
    const box=await rect('[data-hex=C3]'),checks=[];
    for(const to of ['B4','C3']){
     const node=first('[data-hex='+to+']');
     await p.mouse.move(1,1);await node.focus();
     const a=await status();await h.shot('21'+to);
     await p.keyboard.press('Tab');await node.hover();
     const b=await status();assert.deepEqual(a,b);
     const r=risks.find(z=>z.to===to);
     assert.deepEqual(b.marked.sort(),r.sources.map(x=>x.at).sort());
     assert.deepEqual(box,await rect('[data-hex=C3]'));assert(b.seen.every(Boolean),JSON.stringify(b));
     assert(b.text.includes(r.body));assert(b.text.includes(r.reach));
     checks.push(b);
    }
    if(width===1152){await first('[data-hex=C3]').focus();await p.keyboard.press('Enter');console.log(width,JSON.stringify(checks));continue;}
    console.log(width,JSON.stringify(checks));
   }
   await h.order(c);
  }
  await h.wait('[data-cp-action]');await h.shot('28');assert.deepEqual(await h.save('po'),save);
 }finally{await h.close();}
}
(async()=>{for(const width of [1152,1280])await run(width);})().catch(e=>{console.error(e);process.exitCode=1;});
