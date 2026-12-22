'use strict';
const assert=require('node:assert/strict'),B=require('../core.cjs'),A=require('../../battle/core.cjs'),F=require('../../app/flow.cjs');
const start=(homeMode,stewardship=false)=>F.open(B.create({name:'Ranny na zmianie',seed:246013,settlement:'crew',homeMode,stewardship}));
function pilot({mode='mobile',priority='care',reserve=true,stewardship=false,clinic=false,stop=null,pledge=false}={}){
 let g=start(mode,stewardship), orders=[];
 const s=()=>g.campaign, a=()=>g.battle;
 function send(type,params={}) {
  const cmd={type,...params};orders.push({hour:s().hour,round:a()?.round??null,...cmd});
  try {g=F.transition(g,cmd);while(a()?.side==='enemy')g=F.transition(g,A.choose(a()));}
  catch(e){throw Error(JSON.stringify(cmd)+' @ '+s().hour+' '+s().place+' '+e.message,{cause:e});}
 }
 function pick(type,id,to){
   const cmd=A.legal(a()).find(o=>o.type===type&&(!id||o.actor===id)&&(!to||[o.to,o.target,o.parcel].includes(to)));
   assert(cmd,[type,id,to,a()?.round].join(' '));const {type:t,...params}=cmd;send(t,params);
 }
 function wait(predicate){let n=0;while(predicate()){assert(++n<100);if(s().paused)send('waitHour');else send('tick',{hours:1});}}
 const walk=to=>{send('travel',{to});wait(()=>s().travel);};
 function report(label){
   return {label,hour:s().hour,home:s().home.place,place:s().place,
    health:Object.fromEntries(Object.values(s().roster).map(u=>[u.id,{hp:u.hp,injury:u.injury}])),
    field:B.living(s()).map(e=>e.id), crew:s().home.crew, fuel:s().home.fuel, stock:s().home.stock, gold:s().gold,rations:s().rations,
    jobs:B.preview(s(),{type:'jobs'}), progress:s().completed.at(-1)?.progress};
 }
 send('hire',{id:'ira'});send('hire',{id:'olin'});
 if(mode==='mobile')send('moveHome',{to:'ford',pause:true});
 if(pledge)send('wardPledge',{offerId:'first-ford',place:'ford'});
 send('accept',{offerId:'first-ford'});wait(()=>s().travel);send('begin');
 for(const cmd of require('./B19-first-246013.json')){assert(a());send(cmd.type,Object.fromEntries(Object.entries(cmd).filter(([k])=>k!=='type')));}
 assert.equal(a(),null);
 assert.equal(s().completed.at(-1).progress.done,3);
 assert.equal(s().roster.lena.hp,3);
 send('closeReport');
 if(mode==='fixed')walk('home');
 else wait(()=>s().home.travel);
 const before=report('spotkanie');
 if(stop==='meeting')return s();
 if(reserve)send('swapHome',{stay:'lena',join:null});
 if(clinic){
   const till=s().hour+3;wait(()=>s().hour<till);
   assert.equal(s().home.jobs.care.lena,3);
   const from=report('opieka w tle');
   send('heal',{id:'lena'});
   const after=report('lecznica');
   assert.equal(s().home.jobs.care.lena,undefined);
   assert.equal(s().roster.lena.hp,10);
   assert.equal(after.jobs.log.filter(e=>e.code==='heal'&&e.id==='lena').length,0);
   return {from,after,orders};
 }
 let target;if(mode==='mobile'){target='mill';}
 if(priority==='food')send('priority',{job:'care',level:0});
 if(priority==='fuel')send('reserveFuel',{to:target});
 if(priority==='fuelManual'){send('priority',{job:'care',level:1});send('priority',{job:'fuel',level:2});}
 // The same plain journey plus a real contract. One source of differences is staffing,
 // not fake battle results or an invented deadline.
 send('accept',{offerId:'road-toll'});wait(()=>s().travel);send('begin');
 pick('move','olin','D2');pick('guard','olin');pick('move','miran','D6');pick('guard','miran');
 while(a())pick('guard');
 assert.equal(s().completed.at(-1).progress.done,2);
 const after=report('po drugiej robocie');
 send('closeReport');walk(mode==='fixed'?'home':'ford');
 const att=report('przed kolejnym wyborem');
 if(stop==='return')return s();
 const ready=target?B.preview(s(),{type:'moveHome',to:target}):null;
 if(mode==='mobile'&&ready.canMove)send('moveHome',{to:target,pause:true});
 else if(B.preview(s(),{type:'houseWork'}).meeting&&reserve&&s().roster.lena.hp===10)send('fieldJoin',{id:'lena'});
 const final=report('rozkaz po spotkaniu');
 assert.deepEqual(B.importSave(B.exportSave(s())),{...s(),paused:true});
 return {mode,priority,reserve,stewardship,before,after,att,ready,final,orders};
}
function main(){return ['mobile','fixed'].flatMap(mode=>[
 pilot({mode,priority:null}),pilot({mode,priority:mode==='mobile'?'fuel':'food'}),pilot({mode,priority:null,reserve:false}),...(mode==='mobile'?[pilot({mode,priority:'fuelManual'})]:[])
]);}
if(require.main===module)console.log(JSON.stringify(main(),null,2));
module.exports={pilot,main};
