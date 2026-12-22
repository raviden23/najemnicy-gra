'use strict';
const assert=require('node:assert/strict');
const B=require('../core.cjs'),A=require('../../battle/core.cjs'),P=require('../../battle/proof.cjs'),R=require('./b3.cjs'),S=require('./b6.cjs'),Y=require('../../battle/a3.cjs');
const run=S.run,wait=S.wait,slot=(id,k)=>({type:'place',id,slot:k}),hire=id=>({type:'hire',id}),buy=qty=>({type:'buyRation',qty});
const save=B.exportSave,load=B.importSave;
const yard={type:'deck',op:'build',kind:'yard',x:3,y:2,rot:0};
function home(s){
 s=run(s,...(s.report?[{type:'closeReport'}]:[]),{type:'travel',to:'home'});
 return wait(s,s.travel.duration);
}
function base(growth){
 const s=run(B.create({settlement:'legacy',name:'Warta znad Łachy',seed:246013,growth}),hire('ira'),hire('olin'));
 const f=R.shortFord(Y.nextBattle(s,'first-ford'),'ira',20);
 const night=R.shortFord(Y.nextBattle(f.state,'second-ford',[slot('lena',0)]),'lena',2);
 assert.equal(night.result.progress.done,1);
 assert(night.result.units.find(u=>u.id==='lena').marks.includes('held'));
 return home(night.state);
}
const info=s=>({hour:s.hour,gold:s.gold,rations:s.rations,clasp:s.cargo.buckle,learned:s.dispositions.training,field:B.living(s).map(u=>[u.id,u.hp,u.skills]),reserve:s.home.crew});
function known(state,subject,type,actor){
 const b=A.create(state.pending),move={type:'move',actor:subject,to:'C4'};
 const first=P.play(b,[move]);
 return A.legal(first).find(o=>o.type===type&&o.actor===subject&&o.target===actor);
}
const hold=(b,id,to)=>P.play(b,[{type:'move',actor:id,to},{type:'guard',actor:id}]);
function testWart(s,who='lena',field=true){
 const ph=Y.nextBattle(s,'road-toll',[slot(who,0),slot('olin',1),slot('miran',3)]);
 let b=hold(A.create(ph.pending),'olin','D2');
 b=hold(b,'miran','D6');
 const move=A.legal(b).find(o=>o.type==='move'&&o.actor===who&&o.to==='C2');
 assert(move);
 b=P.play(b,[move]);const relieve=A.legal(b).find(o=>o.actor===who&&o.type==='relieve'&&o.target==='olin');
 if(field){assert(relieve);b=P.play(b,[relieve]);}
 else b=P.play(b,[{type:'guard',actor:who}]);
 b=Y.policy(b,{});
 const result=A.result(b);
 return {entry:info(ph),after:info(P.settled(ph,b)),relieve,result,orders:b.history};
}
function relay(s){
 s=run(s,{type:'swap',kind:'armor',id:'lena',other:'miran'});
 const ph=Y.nextBattle(s,'first-recover',[slot('lena',0),slot('olin',1)]);
 const rel=known(ph,'lena','relay','olin');assert(rel);
 let b=P.play(A.create(ph.pending),[{type:'move',actor:'lena',to:'C4'},rel]);
 const ret=A.legal(b).find(o=>o.type==='return'&&o.actor==='olin'&&o.to==='B3');assert(ret);
 b=P.play(b,[ret,{type:'deliver',actor:'olin'},P.retreat]);
 return {entry:info(ph),after:info(P.settled(ph,b)),result:A.result(b),orders:b.history};
}
function choose(mode,skill){
 const s=base(mode),c=run(s,{type:mode==='promotion'?'promote':'train',skill,id:'lena'});
 const checked=load(save(c));
 assert.deepEqual(checked.dispositions.training,c.dispositions.training);
 return skill==='relieve'?testWart(checked):relay(checked);
}
function mentorBase(){
 let s=base('history');
 s=run(s,yard,{type:'train',id:'lena',skill:'relieve'},buy(10),hire('runa'),{type:'swapHome',stay:'lena'});
 // Make the absence of a token real rather than injecting cargo.
 while(s.cargo.buckle)s=run(s,{type:'sell',itemId:'buckle'});
 return s;
}
function mentor(){
 const s=mentorBase();
 const before=info(s);
 assert.equal(before.clasp,0);
 const m=run(s,{type:'mentor',id:'runa',teacher:'lena',skill:'relieve'});
 assert.equal(m.hour,s.hour+12);assert.equal(m.cargo.buckle,0);
 return {before,after:info(m),field:testWart(load(save(m)),'runa')};
}
function concurrent(){
 let s=run(base('history'),yard,hire('runa'),{type:'swapHome',stay:'lena'},{type:'yardTrain',id:'lena',skill:'relieve'});
 const before=info(s);const entry=Y.nextBattle(s,'road-toll');
 let b=hold(A.create(entry.pending),'olin','D2');b=hold(b,'miran','D6');b=Y.policy(b,{});
 const paid=P.settled(entry,b);assert.equal(paid.home.work.lesson.skill,'relieve');assert(paid.home.work.lesson.elapsed>0);
 let n=home(load(save(paid)));
 if(n.home.work.lesson)n=wait(n,12-n.home.work.lesson.elapsed);
 assert(n.roster.lena.skills.includes('relieve'));
 return {before,during:paid.home.work.lesson,after:info(n)};
}
function main(){
 const results={};
 for(const mode of ['promotion','practice','history']){
  results[mode]={};for(const skill of ['relieve','relay'])results[mode][skill]=choose(mode,skill);
 }
 results.mentor=mentor();results.concurrent=concurrent();results.free=testWart(run(base('history'),buy(2)),'lena',false);
 return results;
}
if(require.main===module)console.log(JSON.stringify(main(),null,2));
module.exports={base,choose,mentor,mentorBase,concurrent,main,testWart};
