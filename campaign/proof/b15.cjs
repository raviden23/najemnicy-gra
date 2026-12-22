'use strict';
const assert=require('node:assert/strict'),B=require('../core.cjs'),A=require('../../battle/core.cjs'),R=require('./b3.cjs'),W=require('./b6.cjs'),Y=require('../../battle/a3.cjs');
const {sim}=require('../../tests/convoy.cjs');
const run=W.run,wait=W.wait,close={type:'closeReport'},fuel={type:'housePolicy',policy:'fuel'},food={type:'housePolicy',policy:'food'};
const reserve=(to='mill')=>({type:'reserveFuel',to});
const depart=to=>({type:'travel',to});
const measure=s=>({hour:s.hour,place:s.place,home:s.home.place,gold:s.gold,rations:s.rations,fuel:s.home.fuel,
 stock:s.home.stock,rights:s.h2.sites[s.home.place],target:s.home.work.reserveFuelTo,policy:s.home.work.policy});
function start({stewardship=true,pledge='ford'}={}){
 const x=sim({mode:'mobile',meet:'ford',policy:'food',stop:2,stewardship,pledge}).stages.at(-1);
 let s=run(B.importSave(x.save),close);
 if(s.home.travel)s=wait(s,s.home.travel.duration-s.home.travel.elapsed);
 assert(B.preview(s,{type:'houseWork'}).meeting);
 assert.equal(s.hour,12);assert.equal(s.home.fuel,2);return s;
}
function comp(kind,options={}){
 let s=start(options), interventions=0;
 if(kind==='manual'){s=wait(run(s,fuel),4);s=run(s,food);interventions=2;}
 if(kind==='fuel'){s=run(s,fuel);interventions++;}
 if(kind==='food'){s=run(s,food);interventions++;}
 if(kind==='mixed'){
   s=run(s,reserve());interventions++;
   s=B.importSave(B.exportSave(s));assert.equal(s.home.work.reserveFuelTo,'mill');assert(s.paused);
 }
 const departure=measure(s);
 const entry=Y.nextBattle(s,'road-toll');
 const toll=R.shortToll(entry);
 s=run(toll.state,close,depart('ford'));s=wait(s,s.travel.duration);
 const meeting=measure(s),route=B.preview(s,{type:'moveHome',to:'mill'});
 if(route.canMove){s=run(s,{type:'moveHome',to:'mill',pause:true});assert.equal(s.home.work.reserveFuelTo,null);}
 s=run(s,depart('mill'));s=wait(s,s.travel.duration);
 const field=measure(s);
 const q=Y.nextBattle(s,'sealed-recovery',[{type:'place',id:'miran',slot:0}]),t=R.makeFight(q);
 const go=(type,actor,target)=>{t.act(c=>c.type===type&&(!actor||c.actor===actor)&&(!target||[c.to,c.target,c.parcel].includes(target)));t.ai();};
 go('move','miran','D3');go('pickup','miran','seal');go('move','olin','C3');go('guard','olin');
 while(!t.done()&&t.current.round<2)go('guard');
 go('handoff','miran','olin');go('move','olin','B4');go('deliver','olin');
 if(!t.done())t.cmd({type:'retreat'});
 const r=t.finish();
 s=wait(r.state,Math.max(0,40-r.state.hour));
 if(B.preview(s,{type:'houseWork'}).meeting&&s.home.stock.food)s=run(s,{type:'houseCollect'});
 return {kind,interventions,departure,afterToll:measure(toll.state),meeting,route,field,
   result:r.result.progress,bonus:r.state.completed.at(-1).punctual,after:measure(s)};
}
function main(){return {normal:Object.fromEntries(['manual','fuel','food','mixed'].map(k=>[k,comp(k)])),
 trial:Object.fromEntries(['mixed','fuel','food'].map(k=>[k,comp(k,{pledge:null})]))};}
if(require.main===module)console.log(JSON.stringify(main(),null,2));
module.exports={start,comp,main,reserve,measure};
