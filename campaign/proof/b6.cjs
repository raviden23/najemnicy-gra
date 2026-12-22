'use strict';
const assert=require('node:assert/strict');
const B=require('../core.cjs'),A=require('../../battle/core.cjs'),P=require('../../battle/proof.cjs');
const {start,nextBattle,policy}=require('../../battle/a3.cjs'),{loose}=require('../../battle/a4.cjs');
const run=(s,...c)=>c.reduce(B.dispatch,s);
const create=mode=>B.create({settlement:'legacy',name:'Próba B6',seed:246013,homeMode:mode});
const build=(kind,x,y,rot)=>({type:'deck',op:'build',kind,x,y,rot});
const still=build('still',1,0,0),yard=build('yard',3,1,1),forge=build('forge',3,0,1);
const plan=policy=>({type:'housePolicy',policy});
const resume={type:'pause',paused:false},close={type:'closeReport'};
const tick=hours=>({type:'tick',hours});
const walk=to=>({type:'travel',to});
const moveHome=to=>({type:'moveHome',to,pause:true});
const collect={type:'houseCollect'};
function wait(s,h){
  const end=s.hour+h;
  while(s.hour<end)s=run(s,...(s.paused?[resume]:[]),tick(Math.min(24,end-s.hour)));
  return s;
}
const hire=id=>({type:'hire',id});
const buy=qty=>({type:'buyRation',qty});
const show=s=>({hour:s.hour,gold:s.gold,rations:s.rations,home:s.home,place:s.place,partyTravel:s.travel,roster:B.living(s).map(u=>[u.id,u.hp,u.skills])});
function firstCargo(){
  let s=run(create('mobile'),still,plan('fuel'));
  s=wait(s,8);assert.equal(s.home.fuel,15);
  s=wait(run(s,plan('food')),2);assert.equal(s.home.work.elapsed,2);
  s=run(s,moveHome('ford'));assert.equal(s.paused,true);
  s=wait(run(s,walk('ford')),3);
  assert(s.travel&&s.home.travel);assert.equal(s.home.work.elapsed,2);
  const both=JSON.parse(B.exportSave(s));
  s=B.importSave(JSON.stringify(both));assert.equal(s.paused,true);
  s=wait(s,9);assert.equal(s.home.place,'ford');assert.equal(s.home.work.elapsed,0);assert.equal(s.home.stock.food,0);
  s=wait(s,4);assert.equal(s.home.stock.food,3);
  const before=s.rations;
  s=run(s,collect);assert.equal(s.rations,before+3);
  assert.throws(()=>run(B.importSave(B.exportSave(s)),collect),{code:'NO_MATERIALS'});
  return {both:show(both.state),end:show(s)};
}
function firstFord(s){
  const f=nextBattle(run(s,hire('ira'),hire('olin')),'first-ford');
  return P.settled(f,policy(P.play(A.create(f.pending),[{type:'move',actor:'ira',to:'D3'}]),{}));
}
function atTown(s){
  s=run(s,...(s.report?[close]:[]),walk('home'));
  return wait(s,s.travel.duration);
}
function trainCase(mode,send){
  let s=firstFord(create(mode));
  assert.equal(s.roster.ira.hp,3);
  s=atTown(s);
  s=run(s,yard,hire('dobek'),{type:'swapHome',stay:'ira'},{type:'yardTrain',id:'ira'});
  assert.equal(s.home.work.lesson.elapsed,0);
  s=run(s,buy(6));
  if(send){
    // Let the new structure work before dispatch, without changing the early-offer schedule.
    s=wait(s,8);
    s=run(s,{type:'houseRefuel'},moveHome('mill'));
  }
  let n=run(s,{type:'accept',offerId:'road-toll'});
  if(send){
    n=wait(n,2);
    assert(n.travel&&n.home.travel&&n.home.work.lesson);
    n=B.importSave(B.exportSave(n));
  }
  n=wait(n,n.travel.duration-n.travel.elapsed);
  n=run(n,{type:'begin'});
  const t=P.play(A.create(n.pending),[{type:'move',actor:'olin',to:'D2'},{type:'guard',actor:'olin'},{type:'move',actor:'miran',to:'D6'},{type:'guard',actor:'miran'}]);
  n=run(P.settled(n,policy(t,{})),close);
  if(send){
    n=run(n,walk('mill'));n=wait(n,Math.max(n.travel.duration,n.home.travel.duration-n.home.travel.elapsed));
  }else n=atTown(n);
  n=wait(n,12-(n.home.work.lesson?.elapsed??12));
  assert(n.roster.ira.skills.includes('relay'));assert.equal(n.roster.ira.hp,3);
  assert(!n.home.work.lesson);
  assert(!n.pending);
  return n;
}
function shellCase(){
 const road=nextBattle(start(),'road-toll');
 const moves=[{type:'move',actor:'olin',to:'D2'},{type:'guard',actor:'olin'},{type:'move',actor:'miran',to:'D6'},{type:'guard',actor:'miran'}];
 let s=atTown(P.settled(road,policy(P.play(A.create(road.pending),moves),{})));
 s=run(s,still,forge,plan('stock'));
 s=wait(s,16);
 const gear=B.preview(s,{type:'forgeArmor',id:'olin'});
 assert.equal(gear.reason,null);
 const prep=(make)=> {
   let x=make?run(s,{type:'forgeArmor',id:'olin',armorId:gear.armorId,allowance:gear.allowance}):run(s,{type:'repair',id:'olin'});
   x=wait(run(x,plan('paste')),8);
   x=run(x,plan('stock'),...(make?[{type:'assignPaste',id:'lena'}]:[]),buy(10));
   const f=nextBattle(B.importSave(B.exportSave(x)),'southern-ford');
   x=run(P.settled(f,P.play(A.create(f.pending),[{type:'move',actor:'ira',to:'D3'},...['ira','olin','lena','miran'].map(actor=>({type:'guard',actor})),P.retreat])),close);
   assert.equal(x.home.stock.compound,1);
   return nextBattle(x,'salt-return');
 };
 const branches={};
 const {brine,fast}=require('../../battle/a4.cjs');
 for(const make of [true,false]){
   const start=prep(make), moves=make?[...loose.slice(0,2),{type:'pasteMove',actor:'lena',to:'C4'},...loose.slice(3)]:brine;
   const b=P.play(A.create(start.pending),moves);
   const ret=A.legal(b).find(c=>c.type==='return'&&c.actor==='olin'&&c.to==='B5');
   assert(ret);
   const res=P.play(b,[ret,{type:'deliver',actor:'olin'},P.retreat]);
   const out=P.settled(start,res);
   assert.equal(out.home.stock.compound,make?0:1);
   assert.equal(B.importSave(B.exportSave(out)).dispositions.crafted,Number(make));
   branches[make?'paste':'normal']={entry:start.pending,ret,result:A.result(res),out:show(out)};
 }
 return branches;
}
function wipeWithStill(){
 const M=(actor,to,type='move')=>({type,actor,to}), H=(actor,target)=>({type:'attack',actor,target:'foe:'+target});
 const G=actor=>({type:'guard',actor}), D=(actor,to)=>M(actor,to,'disengage');
 let s=run(create('mobile'),still,plan('paste'),hire('ira'),...['ira','miran','lena'].map(id=>({type:'trade',id,kind:'armor',gearId:'coat'})));
 s=wait(s,8);assert.equal(s.home.stock.compound,1);
 s=run(s,{type:'assignPaste',id:'ira'},plan('stock'));
 s=nextBattle(s,'southern-ford');
 const b=P.play(A.create(s.pending),[
   M('ira','E3'),H('ira',0),M('lena','D5'),H('lena',1),M('miran','C4'),G('miran'),M('lena','D4'),H('lena',0),
   M('miran','E3'),H('miran',0),D('miran','F3'),D('lena','E3'),D('lena','D4'),D('miran','E3'),D('miran','F3')]);
 assert.equal(A.result(b).supply.pasteUsed,false);
 s=P.settled(s,b);assert.equal(s.home.stock.compound,0);assert.equal(s.home.work.pasteCarrierId,null);
 assert.equal(B.living(s).length,0);
 s=B.importSave(B.exportSave(s));
 const f=nextBattle(s,'relief-1');assert(!f.pending.supply);
 const res=policy(A.create(f.pending),{[f.pending.units[0].id]:'C4'});
 s=P.settled(f,res);assert.equal(A.result(res).progress.done,1);
 s=run(s,close,...['jada','mora','toren'].map(hire));
 assert.equal(B.living(s).length,3);
 assert.equal(s.home.deck.modules[0].kind,'still');
 return {post:show(s),offers:B.preview(s).offers.map(o=>o.id)};
}
function nextMill(s,{trained=true,position=true}={}){
 if(trained)s=run(s,{type:'fieldJoin'});
 if(position)s=run(s,{type:'place',id:'ira',slot:0});
 const next=nextBattle(s,'first-recover');
 const a=A.create(next.pending), b=A.dispatch(a,{type:'move',actor:'ira',to:'C4'});
 return {entry:show(next),early:next.undertaking.early,relay:A.legal(b).some(c=>c.type==='relay'&&c.actor==='ira')};
}
function comparison(){
 const immediate=nextMill(run(firstFord(create('mobile')),close),{trained:false,position:false});
 const fixed=nextMill(trainCase('fixed',false)), parked=nextMill(trainCase('mobile',false)), mobile=nextMill(trainCase('mobile',true));
 return {immediate,fixed,parked,mobile};
}
if(require.main===module){
 const key=process.argv[2]??'firstCargo';
 const result=({firstCargo, fixed:()=>show(trainCase('fixed',false)), kept:()=>show(trainCase('mobile',false)), sent:()=>show(trainCase('mobile',true)),shellCase,comparison,wipeWithStill})[key]();
 console.log(JSON.stringify(result,null,2));
}
module.exports={firstCargo,trainCase,shellCase,comparison,wipeWithStill,create,wait,run,still,yard,forge};
