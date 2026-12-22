'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const B=require('../core.cjs'),{main,pilot}=require('../proof/b17.cjs');
const start=opts=>B.create({name:'Próba załogi',seed:246013,settlement:'crew',...opts});
const bind=(s,type,x={})=>B.dispatch(s,{type,...x});
const read=f=>fs.readFileSync(path.join(__dirname,'../proof',f),'utf8');
const repause=s=>({...s,paused:true});
test('authentic saves v6/v7 stay legacy, transit and lesson preserved',()=>{
 for(const old of [6,7]){
   const file=read(old===6?'B11-archived-v6.json':'B17-archived-v7.json'), actual=JSON.parse(file);
   assert.equal(actual.version,old);
   const v=B.importSave(file);
   assert.equal(v.format,JSON.parse(B.exportSave(v)).version);assert.equal(v.home.jobs,undefined);assert.equal(v.hour,actual.state.hour);
   assert.deepEqual(v.home.travel,actual.state.home.travel);
   if(old===6)assert.equal(v.home.work.lesson.elapsed,actual.state.home.work.lesson.elapsed);
   assert.deepEqual(B.importSave(B.exportSave(v)),v);
 }
});
test('crew uses one civilian with no wage or ration charge: reassign living units without teleporting',()=>{
 let s=start(); assert.equal(B.preview(s,{type:'jobs'}).people[0].id,'tola');
 for(const id of ['ira','olin'])s=bind(s,'hire',{id});
 s=bind(s,'swapHome',{stay:'ira',join:null});
 assert.equal(B.preview(s).mealSize,4);
 assert.equal(B.preview(s,{type:'travel',to:'mill'}).rations,0);
 s=bind(s,'swapHome',{stay:'lena',join:null});assert.equal(B.living(s).length,2);
 assert.throws(()=>bind(s,'accept',{offerId:'first-ford'}),{code:"NEED_RECRUIT"});
 s=bind(s,'swapHome',{stay:'olin',join:null});
 assert.throws(()=>bind(s,'swapHome',{stay:'miran',join:null}),{code:"HOUSE_CREW"});
 const slot=s.roster.miran.startSlot;
 s=bind(s,'swapHome',{stay:'miran',join:'ira'});
 assert.equal(s.roster.ira.startSlot,slot); assert.equal(B.living(s).length,1);
 s=bind(s,'fieldJoin',{id:'lena'});assert.equal(B.living(s).length,2);
 s=bind(s,'travel',{to:'ford'});
 s=bind(s,'tick',{hours:6});
 assert.throws(()=>bind(s,'fieldJoin',{id:'olin'}),{code:"NOT_HERE"});
 assert.throws(()=>bind(s,'swap',{kind:'armor',id:'olin',other:'lena'}),{code:"NOT_HERE"});
 s=bind(s,'priority',{job:'care',level:0});
 assert.deepEqual(B.importSave(B.exportSave(s)),repause(s));
});
test('shared clock, rainless right, actual quote and unfinished draw on departure',()=>{
 let s=start({stewardship:true});
 s=bind(s,'priority',{job:'fuel',level:2});
 s=bind(s,'pause',{paused:false});s=bind(s,'tick',{hours:3});
 assert.equal(s.home.jobs.draw.fuel,3);
 s=bind(s,'deck',{kind:'yard',op:'build'});
 assert.equal(s.home.mass,7);
 const q=B.preview(s,{type:'moveHome',to:'ford'});assert.equal(q.hours,14);assert.equal(q.fuel,11);
 assert.throws(()=>bind(s,'moveHome',{to:'ford'}),{code:"HOUSE_MOVE"});
 s=bind(s,'houseRefuel');s=bind(s,'moveHome',{to:'ford'});
 assert.equal(s.home.jobs.draw.fuel,0);assert.equal(s.home.jobs.draw.food,0);
 assert.deepEqual(B.importSave(B.exportSave(s)),repause(s));
 s=bind(s,'tick',{hours:14});assert.equal(s.home.place,'ford');assert.equal(s.home.fuel,4);
 s=bind(s,'pause',{paused:false});s=bind(s,'tick',{hours:12});
 const works=B.preview(s,{type:'jobs'});
 assert.equal(s.home.fuel,14);assert.equal(s.h2.sites.ford.used,2);
 assert.equal(works.tasks.find(t=>t.id==='fuel').reason,'dry');
 assert.equal(works.log.filter(e=>e.code==='dry').length,1);
});
test('rejects malformed roster and forged cross-version jobs',()=>{
 const s=start(), raw=JSON.parse(B.exportSave(s));
 for(const f of [
  x=>{x.state.home.crew=['lena','lena'];},x=>{x.state.home.crew=['tola'];},
  x=>{x.state.home.stock.brine=1;},x=>{x.state.home.jobs.draw.fuel=8;},
  x=>{x.version=x.state.format=x.data=7;}
 ]){
  const copy=structuredClone(raw);f(copy);
  assert.throws(()=>B.importSave(JSON.stringify(copy)),{code:"SAVE_FORMAT"});
 }
});
test('same legal Ford and two tills: staffing costs one fighter, order changes readiness',()=>{
 const r=main(), get=(m,p,k=true)=>r.find(v=>v.mode===m&&v.priority===p&&v.reserve===k);
 const m=get('mobile',null), fuel=get('mobile','fuel'), manual=get('mobile','fuelManual'), no=get('mobile',null,false);
 for(const x of r){assert.equal(x.before.health.lena.hp,3);assert.equal(x.after.progress.done,2);}
 assert.equal(m.after.field.length,3);assert.equal(no.after.field.length,4);
 assert.equal(m.att.hour,27);assert.equal(fuel.att.hour,27);assert.equal(m.att.health.lena.hp,10);
 assert.equal(fuel.after.health.lena.hp,3);assert.equal(fuel.att.health.lena.hp,10);
 assert.equal(m.ready.canMove,false);assert.equal(fuel.ready.canMove,true);
 assert.equal(manual.att.jobs.changes,2);assert.equal(manual.ready.canMove,true);
 assert.equal(get('fixed','food').att.hour,get('fixed',null).att.hour);
 assert.equal(get('fixed',null).att.health.lena.hp,10);assert.equal(get('fixed','food').att.health.lena.hp,3);
 assert(get('fixed','food').att.stock.food>get('fixed',null).att.stock.food);
});

test('paid clinic takes an existing patient off the rota and cannot heal them twice',()=>{
 const {from,after}=pilot({clinic:true});
 assert.equal(after.hour-from.hour,6);
 assert.equal(after.gold-from.gold,-10);
 assert.deepEqual(after.crew,from.crew);
 assert.equal(after.stock.food-from.stock.food,3);
});
