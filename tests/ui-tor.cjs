'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs'),F=require('../app/flow.cjs');
const {launch,cp}=require('./rider.cjs'),cli=require('../tools/cli.cjs');
const base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-tor-'));
const fixed=key=>path.resolve(__dirname,'fixtures/tor/'+key+'.json');
const examples=require('./fixtures/tor/rozkazy.json');
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]]){
   const s=examples.find(e=>e.key==='Olin-pusto'&&e.trace&&!e.swap);
   const load=fixed(s.key),dir=path.join(base,width+'-przejazd');
   const q=await launch(dir,{width,height}),{p,shot,click,wait,c,exists,order}=q;
   try{
    await q.load(load);await wait(cp('begin-wheel'));await shot('00-po-imporcie');
    for(const id of ['begin','begin-wheel','leave-offer']){
     const rect=await p.locator(cp(id)).boundingBox();
     console.log({id,rect});a(rect.y+rect.height<height);a(await p.locator(cp(id)).evaluate(x=>{
       const r=x.getBoundingClientRect();return x.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
     }));
    }
    await shot('01-umowa');await click('details[data-scout] summary');
    await p.locator('.cp-scout-map').scrollIntoViewIfNeeded();await shot('02-zwiad');
    await c('begin-wheel');await wait('[data-bt-side=player]');
    await shot('03-slad');
    if(!await exists('[data-nj=speed].nj-is-fast'))await click('[data-nj=speed]');
    let g=F.recover(fs.readFileSync(load,'utf8')),our=0;
    for(const cmd of s.orders){
      if(g.battle&&g.battle.side==='enemy')a.deepEqual(cmd,A.choose(g.battle));
      else if(g.battle){
        await order({...cmd,round:g.battle.round,aim:cmd.type==='attack'?A.unit(g.battle,cmd.target).at:null});our++;
      }
      g=F.transition(g,cmd,true);
    }
    await wait('[data-cp-scene=report]');await shot('04-po');
    a.match(await p.locator('body').innerText(),/Ślad osady/);
    const out=await q.save('h22');a.deepEqual(out.state,g.campaign);
    const cl=cli.create({load});a.match(cl.show(),/Rozpoznanie/);a.match(cl.show(),/E5 → B3/);
    cl.step('begin-wheel');a.match(cl.show(),/Osada · E5 → B3/);
    console.log(width+'×'+height+' · '+our+' rozkazów gracza, oba ładunki, 2 żywych rywali · odczyt w CLI');
   }finally{await q.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});

