'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),B=require('../campaign/core.cjs'),A=require('./core.cjs'),P=require('./proof.cjs');
const {base}=require('../campaign/proof/b11.cjs'),{nextBattle}=require('./a3.cjs'),{standard,scripted}=require('./relieve-proof.cjs');
const m=(actor,to)=>({type:'move',actor,to}),g=actor=>({type:'guard',actor}),slot=(id,at)=>({type:'place',id,slot:at});
const houseOrder={type:'train',id:'lena',skill:'relieve'};
function before(){
 const learned=B.dispatch(base('history'),houseOrder);
 assert(learned.roster.lena.skills.includes('relieve'));
 assert(learned.dispositions.training.some(t=>t.id==='lena'&&t.skill==='relieve'));
 const first=nextBattle(learned,'first-recover',[slot('miran',0),slot('olin',1),{type:'buyRation',qty:8}]);
 const battle=P.play(A.create(first.pending),[m('miran','C4'),{type:'pickup',actor:'miran',parcel:'ledger'},g('olin'),g('lena'),g('ira'),
  {type:'handoff',actor:'miran',target:'olin'},P.carry,P.give,{type:'rescue',actor:'lena',target:'ira'},P.retreat]);
 const after=P.settled(first,battle);
 const prep=[slot('lena',0),slot('olin',1),slot('miran',3)];
 let c=B.dispatch(after,{type:'closeReport'});
 for(const cmd of prep)c=B.dispatch(c,cmd);
 const s=B.importSave(B.exportSave(c));
 return {s,learned,after};
}
function branch(state,relieve,to='D3'){
 const s=nextBattle(state,'late-toll');
 assert(s.pending.units.find(u=>u.id==='lena').skills.includes('relieve'));
 let b=A.create(s.pending);
 const first=relieve?scripted('lena',to):[...standard,m('lena',to),g('lena')];
 b=P.play(b,first);
 while(!b.outcome)b=P.play(b,[A.legal(b).find(o=>o.type==='guard')]);
 return {s,b,after:P.settled(s,b)};
}
if(require.main===module){
 const {s,learned,after}=before();
 const output=process.argv[2];
 if(output)fs.writeFileSync(output,B.exportSave(s));
 console.log('learned',learned.hour,learned.gold,learned.rations,learned.cargo.buckle,learned.dispositions.training);
 console.log('before',s.hour,s.gold,s.rations,'first-recover',after.completed.at(-1).progress);
 for(const relieve of [false,true])for(const to of ['D3','C2']){
  const x=branch(s,relieve,to),r=A.result(x.b);
  console.log(relieve,to,x.s.pending.battleSeed,x.after.gold,r.progress,r.rounds,r.units.map(u=>[u.id,u.hp,u.armorLeft,u.injury,u.dead]));
 }
}
module.exports={before,branch};
