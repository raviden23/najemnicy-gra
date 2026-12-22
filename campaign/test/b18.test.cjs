'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../core.cjs'),{pilot}=require('../proof/b17.cjs');
const act=(s,type,props={})=>B.dispatch(s,{type,...props});
const advance=(s,hours)=>act(act(s,'pause',{paused:false}),'tick',{hours});
const meet=()=>pilot({mode:'mobile',stop:'meeting'});
const allClinical=s=>B.preview(s,{type:'jobs'}).log.filter(e=>e.code==='heal'&&e.id==='lena');
test('direct paid lesson takes healthy Olin off the rota for 12 hours',()=>{
 let s=act(meet(),'swapHome',{stay:'olin'}), fuel=s.home.fuel;
 s=act(s,'train',{id:'olin'});
 assert(s.roster.olin.skills.includes('relay'));
 assert.equal(s.hour,24);assert.equal(s.home.fuel,fuel);
 assert.equal(s.home.stock.food,9);assert.deepEqual(s.home.crew,['olin']);
});
test('direct lesson preserves interrupted care but does not let that patient be treated twice',()=>{
 let s=act(meet(),'swapHome',{stay:'lena'});s=advance(s,3);
 assert.equal(s.home.jobs.care.lena,3);
 s=act(s,'train',{id:'lena'});assert.equal(s.home.jobs.care.lena,3);
 assert.equal(s.roster.lena.hp,3);assert(s.roster.lena.skills.includes('relay'));assert.equal(allClinical(s).length,0);
 s=advance(s,5);assert.equal(s.roster.lena.hp,10);assert.equal(allClinical(s).length,1);
});
test('clinic pauses an active paid yard lesson and later resumes it; canceled lessons do not return',()=>{
 let s=act(meet(),'deck',{op:'build',kind:'yard'});
 s=act(s,'swapHome',{stay:'lena'});s=act(s,'priority',{job:'care',level:0});s=act(s,'yardTrain',{id:'lena'});
 s=advance(s,2);
 assert.equal(s.home.work.lesson.elapsed,2);
 assert.equal(s.home.jobs.draw.food,2);
 const food=s.home.stock.food,draw=s.home.jobs.draw.food;s=act(s,'heal',{id:'lena'});assert.equal(s.roster.lena.hp,10);
 assert.equal(s.home.work.lesson.elapsed,2);assert.equal(allClinical(s).length,0);
 assert.equal(s.home.stock.food-food,3*Math.floor((draw+6)/4));
 const raw=B.exportSave(s),r=B.importSave(raw);
 assert(r.paused);assert.equal(r.home.work.lesson.elapsed,2);
 const cancelled=act(r,'yardCancel');assert.equal(cancelled.home.work.lesson,null);
 assert.equal(advance(cancelled,10).roster.lena.skills.length,0);
 assert(advance(r,10).roster.lena.skills.includes('relay'));
});
test('mid-route patient care is frozen and resumes only in the remainder of settlement after docking',()=>{
 let state=meet();
 const s=()=>state,cmd=(type,props)=>{state=act(state,type,props);};
 const wait=stop=>{let n=0;while(stop()){assert(++n<30);state=advance(state,1);}};
 const first=require('../proof/b3.cjs');
 cmd('swapHome',{stay:'lena'});wait(()=>s().hour<15);
 assert.equal(s().home.jobs.care.lena,3);
 cmd('houseRefuel');cmd('moveHome',{to:'mill',pause:true});
 const paused=s();cmd('tick',{hours:1});assert.deepEqual(s(),paused);
 wait(()=>s().home.travel.elapsed<7);
 assert.equal(s().hour,22);assert.equal(s().home.jobs.care.lena,3);
 const reload=B.importSave(B.exportSave(s()));
 assert.equal(reload.home.jobs.care.lena,3);assert.equal(reload.home.travel.elapsed,7);
 cmd('place',{id:'ira',slot:0});state=first.shortFord(first.go(s(),'second-ford'),'ira',20).state;
 assert.equal(s().home.place,'mill');
 assert.equal(s().home.jobs.care.lena,3+(s().hour-23));
 assert.equal(allClinical(s()).length,0);
 cmd('closeReport');wait(()=>s().hour<28);assert.equal(s().roster.lena.hp,10);
 assert.equal(allClinical(s()).at(-1).hour,28);
});
test('zero field survivors retain reserve, rota, recovery opportunity and paused export on the new ford',()=>{
 const F=require('../../app/flow.cjs'),A=require('../../battle/core.cjs'),{disaster}=require('../../tests/disaster.cjs');
 let g=F.open(B.create({name:'Po nas prom',seed:246013,settlement:'crew'}));
 const go=c=>{g=F.transition(g,c);while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));};
 for(const {from,aim,round,...c} of disaster().stages[0].orders){
  if(c.type==='accept'){
   go({type:'hire',id:'olin'});go({type:'swapHome',stay:'olin'});go({type:'priority',job:'fuel',level:2});
  }
  go(c);
 }
 const s=g.campaign;assert.equal(B.living(s).length,0);assert(s.paused);
 assert.deepEqual(s.home.crew,['olin']);assert.equal(s.home.jobs.levels.fuel,2);assert.equal(s.home.jobs.draw.fuel,2);
 assert.equal(s.home.fuel,20);
 assert(B.preview(s).offers.some(o=>o.id==='relief-1'));
 assert.deepEqual(B.importSave(B.exportSave(s)),s);
 go({type:'tick',hours:15});assert.deepEqual(g.campaign,s);
 go({type:'tick',hours:1});assert.deepEqual(g.campaign,s);
 go({type:'closeReport'});go({type:'waitHour'});assert.equal(g.campaign.hour,s.hour+1);assert(g.campaign.paused);
});
