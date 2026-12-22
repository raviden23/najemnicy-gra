'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../core.cjs');
const R=require('../proof/b3.cjs');
const {issue,hire,accept,tick,start,clear,place,resume,fresh,go,showTrial}=R;

test('paid inspection narrows a real threshold, not the hidden roll; skip if role does not need it',()=>{
  const f=showTrial(3), failure=showTrial(246013);
  assert.deepEqual(f.before.ranges.resolve,[3,8]);
  assert.deepEqual(f.after.trial,{stat:'resolve',revealed:[7,8],useful:true});
  assert.deepEqual(failure.after.trial,{stat:'resolve',revealed:[3,6],useful:false});
  assert.deepEqual([f.branches.trialThenPick.gold,f.branches.trialThenPick.hour],[23,1]);
  assert.deepEqual([f.branches.neraWithoutTrial.gold,f.branches.neraWithoutTrial.hour],[19,0]);
  assert.deepEqual([f.branches.iraWithoutTrial.gold,f.branches.iraWithoutTrial.hour],[24,0]);
  assert.equal(f.branches.trialThenPick.roster.ira.stats.resolve,f.branches.iraWithoutTrial.roster.ira.stats.resolve);
  assert.equal(f.branches.trialThenPick.roster.ira.stats.resolve,8);
  assert.deepEqual(B.preview(resume(f.state),hire('ira')).trial,f.after.trial);
  assert.throws(()=>issue(f.state,{type:'trial',id:'ira'}),{code:'ALREADY_TRIED'});
  assert.throws(()=>issue(fresh(3),{type:'trial',id:'nera'}),{code:'NO_INFORMATION'});
});

test('no-movement clock affects deadline and consumes upkeep without trapping wage debt',()=>{
  let c=fresh(R.testSeed);
  assert.equal(issue(c,tick(8)).hour,0);
  c=issue(c,hire('ira'),{type:'pause',paused:false},tick(8),{type:'pause',paused:true});
  assert.equal(c.hour,8);
  const job=B.preview(c,accept('road-toll'));
  assert.equal(job.earnsEarly,false);
  c=issue(c,accept('road-toll'),tick(24));
  assert.equal(c.paused,true);assert.equal(c.place,'north');
  assert.equal(c.rations,9);
  c=issue(c,{type:'leaveOffer'});
  assert.equal(c.undertaking,null);
  assert.equal(B.preview(c,accept('road-toll')).id,'road-toll');
  assert.equal(B.preview(c).offers.length,3);
});

test('last coin does not close the only way to start; offers and rescue are not claimed twice',()=>{
 let c=R.trialFinances(fresh(3));
 assert.equal(c.gold,1);
 assert.equal(B.preview(c).offers.filter(o=>o.rescue).length,1);
 c=issue(c,accept('relief-1'));
 assert.deepEqual(resume(c),c);
 c=issue(c,start);
 assert.ok(c.pending.units.every(u=>u.id.startsWith('loan-')));
 assert.throws(()=>issue(c,{type:'trade',id:'loan-relief-1-0',kind:'armor',gearId:'coat'}),{code:'PENDING_BATTLE'});
 assert.throws(()=>B.exportSave(c),{code:'SAVE_PHASE'});
});

test('houses, locations and 8 unique positions continue beyond the initial offer',()=>{
  let c=issue(fresh(246013),hire('ira'),hire('olin'));
  c=R.shortFord(go(c,'first-ford')).state;
  const doors=B.preview(c).offers.map(x=>x.id);
  assert.ok(doors.includes('first-recover')&&doors.includes('road-toll')&&doors.includes('second-ford')&&doors.includes('southern-ford'));
  assert.equal(B.preview(c,{type:'travel',to:'north'}).hours,7);
  assert.equal(B.preview(c,{type:'travel',to:'south'}).hours,6);
  const rtn=issue(c,clear,{type:'travel',to:'home'},tick(24));
  const list=B.preview(rtn).recruits;
  const families=new Set([...B.living(rtn),...list].map(x=>x.origin));
  assert.equal(families.size,7);
  let prepared=issue(rtn,{type:'sell',itemId:'buckle'});
  for(const id of ['runa','sil','wika','dobek']){
    if(B.preview(prepared,hire(id)).cost<=prepared.gold)prepared=issue(prepared,hire(id));
  }
  assert.ok(B.living(prepared).length>4);
  assert.equal(new Set(B.living(prepared).map(x=>x.startSlot)).size,B.living(prepared).length);
  prepared=issue(prepared,place('ira',3));
  assert.equal(prepared.roster.ira.startSlot,3);
  assert.deepEqual(resume(prepared),prepared);
});

test('historic v2 rescue input migrates but does not change the offer seed',()=>{
  const fs=require('node:fs');
  const saved=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../proof/B2-start.json'),'utf8'));
  const upgraded=B.importSave(JSON.stringify(saved));
  assert.equal(upgraded.format,JSON.parse(B.exportSave(upgraded)).version);
  assert.equal(upgraded.roster.ira.hp,3);
  assert.deepEqual(upgraded.rescue,{attempts:0,introduced:0,localRecruits:null,dynamic:[],grantPending:false});
  assert.throws(()=>B.importSave(JSON.stringify({...saved,version:888})),{code:'SAVE_VERSION'});
  const restored=R.go(R.resume(upgraded),'first-recover');
  const initial=R.go(upgraded,'first-recover');
  assert.equal(initial.pending.battleSeed,restored.pending.battleSeed);
  assert.equal(initial.pending.battleId,restored.pending.battleId);
});

test('three different authentic commissions run without returning home and persist learned strengths',()=>{
  const a=R.itinerary();
  assert.deepEqual(Object.values(a).map(x=>x.state.place),['ford','north','mill']);
  assert.deepEqual(a.ford.result.progress,{done:1,total:3});
  assert.deepEqual(a.toll.result.progress,{done:2,total:2});
  assert.deepEqual(a.mill.result.progress,{done:1,total:2});
  assert.deepEqual(a.toll.state.roster.olin.skills,['keen']);
  assert.deepEqual(a.toll.state.roster.miran.skills,['lungs']);
  assert.deepEqual(a.mill.state.roster.lena.skills,['steady']);
  assert.equal(a.mill.state.roster.ira.dead,true);
  assert.equal(resume(a.mill.state).roster.ira.hp,0);
  assert.equal(resume(a.mill.state).roster.olin.equipment.durability,0);
  assert.equal(resume(a.mill.state).gold,42);
  assert.equal(resume(a.mill.state).renown,4);
});

test('authentic wipe at zero resources, another lost fight, then local aid, hiring and a new real encounter',()=>{
  const arc=R.actualRescue(true);
  const after=arc.collapse.state;
  assert.equal(after.place,'south');
  assert.deepEqual([after.gold,after.rations,B.living(after).length],[0,0,0]);
  assert.ok(Object.values(after.roster).every(u=>u.dead));
  assert.deepEqual(arc.first.result.progress,{done:0,total:1});
  assert.equal(arc.first.state.gold,0);
  assert.ok(B.preview(arc.first.state).offers.some(x=>x.id==='relief-2'));
  assert.deepEqual(arc.second.result.progress,{done:1,total:1});
  assert.deepEqual(arc.second.result.loot,[]);
  assert.deepEqual([arc.second.state.gold,arc.second.state.rations],[26,12]);
  assert.ok(!B.preview(arc.second.state).offers.some(x=>x.rescue));
  assert.throws(()=>issue(resume(arc.second.state),R.settle(arc.second.result)),{code:'DUPLICATE_RESULT'});
  assert.deepEqual(arc.next.pending.units.map(p=>p.id),['jada','mora','toren']);
  assert.equal(arc.next.pending.missionId,'ford');
  assert.ok(Object.values(arc.local.roster).filter(u=>u.id==='ira'||u.id==='lena'||u.id==='miran').every(x=>x.dead));
  assert.throws(()=>issue(arc.local,{type:'trade',id:'loan-relief-2-0',kind:'armor',gearId:'plate'}),{code:'NOT_HERE'});
});

test('relief never treats recruitment for one day as three permanent crew or writes pending files',()=>{
  const after=R.actualCollapse(true).state;
  const old=B.exportSave(after);
  const underway=issue(B.importSave(old),accept('relief-1'),start);
  assert.throws(()=>B.exportSave(underway),{code:'SAVE_PHASE'});
  const assistance=R.shortRelief(underway,true);
  assert.equal(assistance.state.rescue.attempts,1);
  assert.ok(Object.keys(assistance.state.roster).every(id=>!id.startsWith('loan')));
  assert.equal(B.importSave(old).gold,0);
  assert.ok(B.preview(assistance.state).offers.every(o=>!o.rescue));
  assert.throws(()=>issue(assistance.state,{type:'sell',itemId:'loan-relief-1-0'}),{code:'NOT_IN_STOCK'});
});

test('a one-hour trial can cost a visible premium when departure is urgent',()=>{
  const base=issue(fresh(3),{type:'pause',paused:false},tick(3),{type:'pause',paused:true});
  const inTime=issue(base,hire('ira'));
  assert.equal(B.preview(inTime,accept('road-toll')).earnsEarly,true);
  const inspected=issue(base,{type:'trial',id:'ira'},hire('ira'));
  assert.equal(B.preview(inspected,accept('road-toll')).earnsEarly,false);
  assert.equal(B.preview(inspected,accept('road-toll')).earlyBonus,5);
});

test('untrained escape can beat the lesson through the real next battle, including paying for both injuries',()=>{
  const t=R.compareLesson();
  assert.deepEqual([t.direct.state.gold,t.direct.state.roster.ira.hp,t.direct.state.roster.miran.hp],[53,1,5]);
  assert.deepEqual([t.learned.state.gold,t.learned.state.roster.ira.hp,t.learned.state.roster.miran.hp],[29,3,10]);
  const summary=s=>[s.hour,s.gold,s.roster.ira.hp,s.roster.miran.hp,s.completed.at(-1).progress.done];
  assert.deepEqual(summary(t.withoutLesson.state),[18,57,1,5,1]);
  assert.deepEqual(summary(t.withoutLessonHealed.state),[42,28,10,10,1]);
  assert.deepEqual(summary(t.learnedFast.state),[42,33,3,10,1]);
  assert.deepEqual(summary(t.learnedHealed.state),[60,8,10,10,1]);
});
