'use strict';

const B=require('../core.cjs'), A=require('../../battle/core.cjs');
const testSeed=246013, prepSeed=3;
const issue=(state,...commands)=>commands.reduce(B.dispatch,state);
const hire=id=>({type:'hire',id}), accept=offerId=>({type:'accept',offerId});
const tick=hours=>({type:'tick',hours}),start={type:'begin'},clear={type:'closeReport'};
const place=(id,slot)=>({type:'place',id,slot});
const settle=result=>({type:'settle',result});
const fresh=seed=>B.create({settlement:'legacy',name:'Próba B3',seed});
const resume=state=>B.importSave(B.exportSave(state));
function go(s,offerId) {
 let c=issue(s,accept(offerId));
 if(c.travel)c=issue(c,tick(c.travel.duration));
 return issue(c,start);
}
function makeFight(c){
 let b=A.create(c.pending);
 const cmd=x=>{b=A.dispatch(b,x);};
 return {
  get current(){return b;},
  cmd,
  ai(){while(!A.result(b)&&b.side==='enemy')cmd(A.choose(b));},
  act(order){
   const found=A.legal(b).find(order);
   if(!found)throw Error('No order matching '+String(order)+' at round '+b.round+' step '+b.step);
   cmd(found);
  },
  orders(){return A.legal(b);},
  done(){return A.result(b);},
  guard(){this.act(x=>x.type==='guard');},
  untilEnd(max=450,controller=t=>t.guard()){
   while(!this.done()&&b.step<max)this.current.side==='enemy'?this.ai():controller(this);
  },
  finish() {
   const result=this.done();
   if(!result)throw Error('Battle not resolved');
   return {state:issue(c,settle(result)),result,commands:b.history,battle:b};
  }
 };
}
function showTrial(seed){
 const base=fresh(seed), checked=issue(base,{type:'trial',id:'ira'});
 const pref=B.preview(checked,{type:'hire',id:'ira'}).trial.useful?'ira':'nera';
 const branches={trialThenPick:issue(checked,hire(pref)),iraWithoutTrial:issue(base,hire('ira')),neraWithoutTrial:issue(base,hire('nera'))};
 return {
  state:checked,
  before:B.preview(base,{type:'hire',id:'ira'}),after:B.preview(checked,{type:'hire',id:'ira'}),
  branches
 };
}
function shortFord(c,id='ira',end=2){
 const t=makeFight(c);
 t.cmd({type:'move',actor:id,to:'D3'});
 while(t.current.round<end&&!t.done())t.current.side==='enemy'?t.ai():t.guard();
 if(!t.done())t.cmd({type:'retreat'});
 return t.finish();
}
function shortToll(c){
 const t=makeFight(c);
 t.cmd({type:'move',actor:'olin',to:'D2'});t.act(x=>x.actor==='olin'&&x.type==='guard');t.ai();
 t.cmd({type:'move',actor:'miran',to:'D6'});t.act(x=>x.actor==='miran'&&x.type==='guard');t.ai();
 t.untilEnd();return t.finish();
}
function shortRelief(c,win){
 const t=makeFight(c);
 if(win)t.act(x=>x.actor.endsWith('-0')&&x.type==='move'&&x.to==='C4');
 t.untilEnd();return t.finish();
}
function shortMill(c){
  const t=makeFight(c);
  t.cmd({type:'move',actor:'ira',to:'C4'});
  const taught=t.orders().find(x=>x.type==='relay'&&x.actor==='ira'&&x.target==='olin');
  t.cmd(taught||{type:'pickup',actor:'ira',parcel:'ledger'});t.ai();
  if(!taught) {
    for(const id of ['olin','lena','miran']){
      t.act(x=>x.type==='guard'&&x.actor===id);t.ai();
    }
    t.act(x=>x.type==='handoff'&&x.actor==='ira'&&x.target==='olin');t.ai();
  }
  t.act(x=>x.type==='return'&&x.actor==='olin'&&x.to==='B3');
  t.cmd({type:'deliver',actor:'olin'});t.ai();
  t.cmd({type:'retreat'});return t.finish();
}
const collapseMoves=[
 ['move','ira','E3'],['attack','ira','foe:0'],['move','lena','D5'],['attack','lena','foe:1'],['move','miran','C4'],['guard','miran'],
 ['move','lena','D4'],['attack','lena','foe:0'],['move','miran','E3'],['attack','miran','foe:0'],['disengage','miran','F3'],['disengage','lena','E3'],
 ['disengage','lena','D4'],['disengage','miran','E3'],['disengage','miran','F3']
];
function actualCollapse(extreme=false){
 let c=issue(fresh(testSeed),hire('ira'),...['ira','miran','lena'].map(id=>({type:'trade',id,kind:'armor',gearId:'coat'})));
 if(extreme){
   while(c.hour<108){
     if(c.paused)c=issue(c,{type:'pause',paused:false});
     c=issue(c,tick(Math.min(24,108-c.hour)));
   }
   c=issue(c,{type:'pause',paused:true});
 }
 const t=makeFight(go(c,'southern-ford'));
 for(const [type,id,target] of collapseMoves){
   t.act(o=>o.type===type&&o.actor===id&&(!target||o.target===target||o.to===target));t.ai();
 }
 return t.finish();
}
function itinerary(){
 const roster=issue(fresh(testSeed),hire('ira'),hire('olin'));
 const ford=shortFord(go(roster,'first-ford'));
 const toll=shortToll(go(resume(ford.state),'road-toll'));
 const mill=shortMill(go(resume(toll.state),'first-recover'));
 return {ford,toll,mill};
}
function actualRescue(extreme=false){
 const collapse=actualCollapse(extreme);
 const first=shortRelief(go(resume(collapse.state),'relief-1'),false);
 const second=shortRelief(go(resume(first.state),'relief-2'),true);
 const local=recruitLocally(resume(second.state));
 const next=go(local,'first-ford');
 return {collapse,first,second,local,next};
}
function compareLesson() {
 const older=require('./b2.cjs');
 const raw=B.exportSave(older.firstFord().state);
 const past=resume(B.importSave(raw));
 const immediate=makeFight(go(issue(past,clear,place('miran',0)),'first-recover'));
 const d=(type,id,dest)=>{
   immediate.act(o=>o.type===type&&o.actor===id&&(!dest||o.to===dest||o.target===dest||o.parcel===dest));immediate.ai();
 };
 d('move','miran','C4'); d('pickup','miran','ledger'); d('attack','olin','foe:1');
 d('guard','ira');d('guard','lena');d('handoff','miran','olin');d('return','olin','B3');d('deliver','olin');d('rescue','lena','ira');
 immediate.cmd({type:'retreat'});
 const direct=immediate.finish();
 const learned=older.playOpening(older.fork(raw,'lessonSwap'),'lessonSwap');
 function next(state,path){
   let c=resume(state);
   if(path!=='rush'){
    c=issue(c,{type:'travel',to:'home'},tick(12));
    if(c.rations<8)c=issue(c,{type:'buyRation',qty:8-c.rations});
    c=issue(c,{type:'heal',id:'ira'});
    if(path==='healBoth'&&c.roster.miran.hp<10)c=issue(c,{type:'heal',id:'miran'});
   }
   c=issue(c,place('lena',0));
   return shortFord(go(c,'second-ford'),'lena');
 }
 return {direct,learned,withoutLesson:next(direct.state,'rush'),withoutLessonHealed:next(direct.state,'healBoth'),
    learnedFast:next(learned.state,'rush'),learnedHealed:next(learned.state,'healBoth')};
}
function summary(c){
 return {hour:c.hour,gold:c.gold,rations:c.rations,arrears:c.arrears,place:c.place,
  last:c.completed.at(-1), people:B.living(c).map(({id,hp,injury,skills,startSlot,equipment})=>({id,hp,injury,skills,startSlot,equipment})), open:B.preview(c).offers.map(o=>o.id)};
}
function recruitLocally(c){
 const cards=B.preview(c).recruits;
 const needs=B.company.minimumSquad-B.living(c).length;
 return issue(c,clear,...cards.slice(0,needs).map(x=>hire(x.id)));
}
function trialFinances(c,count=31) {return issue(c,...Array.from({length:count},()=>({type:'buyRation'})));}
module.exports={testSeed,prepSeed,issue,hire,accept,tick,start,clear,place,settle,fresh,resume,go,makeFight,showTrial,
 shortFord,shortToll,shortRelief,shortMill,summary,recruitLocally,trialFinances,actualCollapse,collapseMoves,itinerary,actualRescue,compareLesson};

if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const arc=itinerary();
 const recovery=actualRescue(true);
 const comparison=compareLesson();
 const owner={seed:testSeed,arc:Object.fromEntries(Object.entries(arc).map(([key,x])=>[key,{result:x.result,state:summary(x.state),commands:x.commands}])),
   recovery:Object.fromEntries(['collapse','first','second'].map(k=>[k,{result:recovery[k].result,commands:recovery[k].commands,state:summary(recovery[k].state)}])),
   resumed:{...summary(recovery.local),pending:recovery.next.pending},
   comparison:Object.fromEntries(Object.entries(comparison).map(([k,v])=>[k,{state:summary(v.state),commands:v.commands??v.battle.history}]))};
 if(process.argv.includes('--write')){
   for(const [name,state] of [['B3-collapse.json',recovery.collapse.state],['B3-toll-start.json',arc.ford.state],['B3-after-relief.json',recovery.second.state]])
     fs.writeFileSync(path.join(__dirname,name),B.exportSave(state)+'\n');
   fs.writeFileSync(path.join(__dirname,'B3-scenarios.json'),JSON.stringify(owner,null,2)+'\n');
 }else process.stdout.write(JSON.stringify(owner,null,2)+'\n');
}
