'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {launch}=require('./rider.cjs');
const root=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-crew-'));
async function inspect(w,h,m){
 const q=await launch(path.join(root,String(w)),{width:w,height:h}),{p,c,shot,save,click,cp,exists}=q;
 const jobs=a=>c('jobs',a),panel='[data-crew-home]';
 const shotAndCheck=async tag=>{
   await q.wait(panel);await shot(tag);
   const metrics=await p.locator(panel).evaluate(el=>{
      const a=el.closest('.cp-main').getBoundingClientRect();
      const r=el.getBoundingClientRect();
      return {side:Math.ceil(r.right-a.right),bottom:Math.ceil(r.bottom-a.bottom),extra:el.scrollWidth-el.clientWidth,
       overflow:[...el.querySelectorAll('button,article,small')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText.slice(0,20))};
   });
   console.log(w,tag,JSON.stringify(metrics));assert(metrics.side<=1);assert(metrics.bottom<=0);assert(metrics.extra<=1);assert.equal(metrics.overflow.length,0);
 };
 try{
  await q.start({seed:246013,name:'Niebieskie Płótna',homeMode:m,stewardship:true});
  await c('hire','ira');await c('hire','olin');await c('map');await shot('mapa');
  await c('deck');await shotAndCheck('osada');const initial=await save('start');
  assert(initial.state.home.jobs);assert.equal(initial.state.home.mass,6);
  await jobs('stay:ira');await shotAndCheck('pomoc');
  await jobs('level:food:0');if(m!=='fixed')await jobs('level:fuel:2');
  await click('[data-nj=step]');await shotAndCheck('wybor');
  if(m!=='fixed'){
    const next=await save('po-godzinie');assert.equal(next.state.home.jobs.draw.fuel,2);
    await jobs('course:mill');await shotAndCheck('kurs');await jobs('tab:log');await shotAndCheck('dziennik');
    await jobs('tab:stores');await jobs('cancelCourse');await jobs('level:fuel:0');
  }
  await jobs('level:food:2');await jobs('tab:yard');await shotAndCheck('plac');
  await jobs('build');await shotAndCheck('po-budowie');
  await jobs('join:ira');await jobs('tab:stores');
  const physical=await save('po-zmianie');
  assert.equal(physical.state.home.mass,7);assert.deepEqual(physical.state.home.crew,[]);
  assert.equal(physical.state.home.jobs.draw.food,4);
  await q.resume();await c('deck');await shotAndCheck('wznowienie');
  assert.deepEqual(await save('wczytano'),physical);
  if(m!=='fixed'){await jobs('route');await c('house-target','ford');await q.wait('[data-nj-plan]');await shot('koszt');}
 }catch(e){await shot('blad');throw e;}
 finally{await q.close();}
}
(async()=>{for(const args of [[1280,720,'mobile'],[1152,648,'mobile'],[1366,768,'fixed'],[1920,1080,'mobile']])await inspect(...args);})().catch(e=>{console.error(e);process.exitCode=1;});


