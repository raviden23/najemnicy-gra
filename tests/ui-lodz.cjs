'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');
const {launch,cp}=require('./rider.cjs');
const {fixture}=require('./diag/przystan/postoj.cjs'),cli=require('../tools/cli.cjs');
const base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-lodz-'));
fixture(base);
const load=path.join(base,'Ostatnia-lodz.json');
async function run(width,height,route){
 const tag=width+'-'+route,dir=path.join(base,tag);
 const q=await launch(dir,{width,height});
 const cl=cli.create({load});
 const fit=async s=>{let box=await q.first(s).evaluate(e=>{const r=e.getBoundingClientRect();return {bottom:r.bottom,left:r.left,top:r.top,right:r.right,hit:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};});a(box.hit&&box.bottom<=height&&box.top>=0&&box.left>=0&&box.right<=width,s+JSON.stringify(box));};
 const step=async(name,id)=>{await q.c(name,id);cl.step(name+(id?' '+id:''));};
 const modal=async yes=>{await q.click('[data-nj='+(yes?'confirm':'cancel')+']');cl.step(yes?'tak':'nie');};
 const equal=async n=>{const ui=await q.save(n);cl.step('zapisz '+path.join(dir,n+'-cli.json'));a.deepEqual(ui,JSON.parse(fs.readFileSync(path.join(dir,n+'-cli.json'))));return ui.state;};
 try{
   await q.load(load);await q.shot('01');await fit(cp('dock'));
   await step('dock');await q.shot('02');
   await fit(cp('boat-trip'));await fit(cp('boat-care','olin'));
   const before=await equal('przed');await step('boat-care','olin');await q.shot('03');
   await modal(false);a.deepEqual(await equal('po'),before);
   if(route==='bed'){
    await step('boat-care','olin');await modal(true);await q.shot('04');
    for(let i=0;i<8;i++){await q.click('[data-nj=step]');cl.step('step');}
    await q.shot('05');await fit(cp('boat-join','olin'));await step('boat-join','olin');
    const s=await equal('zdrowy');a.equal(s.roster.olin.hp,10);a.equal(s.quay.boat.returned,30);
   }else{
    await step('boat-trip');await q.shot('04');await modal(true);await q.wait('.cp-boat-path');await step('pause');
    await q.shot('05');const s=await equal('prom');a.equal(s.travel.ferry,true);
    for(let i=0;i<4;i++){await q.click('[data-nj=step]');cl.step('step');}
    await q.shot('06');const landed=await equal('polnoc');a.equal(landed.hour,26);a.equal(landed.place,'north');a.equal(landed.undertaking,null);
   }
   console.log(tag,'ok');
 }catch(e){await q.shot('problem');console.log(q.errors);throw e;}finally{await q.close();}
}
(async()=>{console.log(base);for(const [w,h]of [[1152,648],[1280,720]])for(const r of ['bed','ferry'])await run(w,h,r);})().catch(e=>{console.error(e);process.exitCode=1;});
