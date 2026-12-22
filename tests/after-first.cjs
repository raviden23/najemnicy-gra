'use strict';
const assert=require('node:assert/strict'),A=require('../battle/core.cjs'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs');
const start={name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true};
// Recreate the first tester's final map by issuing real commands. The four
// continuation routes are later tests by the designers, not that tester's choices.
function route({late=true,mode="switch"}={}){
const untrained=mode==='rescue';
let g=F.open(B.create(start)),orders=[],beforeChoice;
const a=()=>g.battle,c=()=>g.campaign;
function prep(extra){
for(const q of require('./first-session.json')){
 if(a()?.side==='enemy')assert.deepEqual(A.choose(a()),q);
 g=F.transition(g,q);
}
function run(q){g=F.transition(g,q);}
run({type:'closeReport'});run({type:'travel',to:'home'});run({type:'tick',hours:6});
for(const id of ['lena','miran'])run({type:'repair',id});
run({type:'houseCollect'});
for(const stay of ['ira','lena'])run({type:'swapHome',stay,join:null});
beforeChoice=B.exportSave(c());
if(!untrained)run({type:'train',id:'dobek',skill:'relay'});
while(c().hour<32)run({type:'waitHour'});
for(let j=0;j<extra;j++)run({type:'waitHour'});
for(const id of ['ira','lena'])run({type:'fieldJoin',id});
assert.deepEqual(F.recover(B.exportSave(c())),g);
}
function issue(q){g=F.transition(g,q);orders.push(q);}
function act(type,params={}){issue({type,...params});while(a()?.side==='enemy')issue(A.choose(a()));}
function pick(type,id,to){let ls=A.legal(a());let q=ls.find(q=>q.type===type&&(!id||q.actor===id)&&(!to||[q.to,q.target,q.trace,q.parcel].includes(to)));if(!q)throw Error(JSON.stringify({type,id,to,legal:ls.filter(x=>x.actor===id)}));act(type,q);}
function go(offerId='first-recover'){act('accept',{offerId});while(c().travel){if(c().paused)act('pause',{paused:false});act('tick',{hours:24});} act('begin');}
const place=(id,slot)=>act('place',{id,slot}),swap=(id,other)=>act('swap',{kind:'armor',id,other});
prep(late?4:0);
assert.deepEqual([c().hour,c().gold,c().rations,c().roster.dobek.skills.includes('relay')],[late?36:32,untrained?17:9,late?8:12,!untrained]);
const save=B.exportSave(c());g=F.recover(save);
const switchGear=mode==='switch',first='dobek',partner=switchGear?'miran':'ira';
let capacity;
if(untrained){
 place('miran',0);place('dobek',1);place('ira',6);
 go();pick('move','miran','C4');pick('pickup','miran','ledger');
 capacity=a().traces[0].capacity;
 while(a()?.round===1)pick('guard');
 pick('handoff','miran','dobek');pick('return','dobek','B3');pick('deliver','dobek');
 assert.equal(A.unit(a(),'miran').hp,0);
 pick('move','ira','B4');pick('rescue','ira','miran');
}else{
place('dobek',0);
if(switchGear){swap('miran','dobek');place('miran',1);place('ira',6);}
go();pick('move',first,'C4');pick('relay',first,partner);
capacity=a().traces[0].capacity;
assert.equal(A.legal(a()).some(q=>q.type==='return'&&q.actor===partner&&q.to==='B3'),switchGear);
if(switchGear){
 pick('return',partner,'B3');
}else{
 pick('disengage',partner,'B3');
 for(const id of ['lena','miran']){
   if(mode==='support')pick('attack',id,'foe:0');
   else pick('guard',id);
 }
 pick('attack',first,'foe:1');
}
pick('deliver',partner);
}
let round=a().round;
const leftDown=a().units.find(u=>u.id===first).hp===0;
pick('retreat');
const result=c().completed.at(-1);
assert.equal(result.progress.done,1);
assert.equal(result.progress.total,2);
const people=B.living(c()).map(u=>({id:u.id,hp:u.hp,armor:u.equipment.durability,injury:u.injury}));
assert.deepEqual(F.recover(B.exportSave(c())),g);
return {mode,late,save,beforeChoice,orders,capacity,round,leftDown,done:result.progress.done,hour:c().hour,gold:c().gold,rations:c().rations,people};
}
if(require.main===module){
 for(const late of [true,false])for(const mode of ['switch','support','exposed','rescue']){
  const {save,beforeChoice,...result}=route({late,mode}); console.log(JSON.stringify(result));
 }
}
module.exports={route};
