'use strict';
// Reversible five-contract branches using the same 34 opening orders. No state injection.
const {test}=require('node:test'), assert=require('node:assert/strict');
const {sim}=require('./rota.cjs'),B=require('../campaign/core.cjs');
const run=options=>Object.fromEntries(sim({...options,equal:true}).stages.map(s=>[s.label,s]));
for(const mode of ['mobile','fixed'])test('Dwie kolejki: jeden wybór, cztery przeżycia, różna stawka w młynie ('+mode+')',()=>{
 const care=run({mode}),rush=run({mode,care:false}),skip=run({mode,lesson:false});
 assert.equal(care.meet.save,rush.meet.save);
 assert.equal(care.meet.save,skip.meet.save);
 const a=B.importSave(care.ford.save);
 {const {groups,...facts}=a.completed[0].fordSummary;assert.deepEqual(facts,{lastRound:7,clocked:0,cleared:3,stranded:0,enemyCleared:true});assert.deepEqual(groups,[1,2,3]);}
 assert.equal(a.roster.lena.hp,3);assert.equal(a.roster.lena.injury,'wound');
 for(const route of [care,rush,skip]){
  const z=B.importSave(route.late.save);
  assert.equal(z.fordFromBattle,1);assert.equal(z.completed.length,5);
  assert.deepEqual(z.completed.map(r=>r.progress.done),[3,2,1,1,2]);
  assert.equal(z.completed[1].units.length,3);
  assert.equal(z.completed[2].units.length,4);
  assert.equal(B.living(z).length,4);
 }
 assert.equal(care.afterLesson.lenaHP,10);assert.equal(rush.afterLesson.lenaHP,3);
 assert.equal(care.afterLesson.subjects,0);assert.equal(rush.afterLesson.subjects,1);
 assert.equal(care.seal.bonus,0);assert.equal(rush.seal.bonus,mode==='mobile'?6:0);
 assert(care.late.hour>rush.late.hour);assert(rush.late.hour>skip.late.hour);
 assert.deepEqual(care.late.injuries,['olin']);assert.deepEqual(rush.late.injuries,['lena','olin']);
 assert.deepEqual(skip.late.injuries,['miran','lena']);
 assert(skip.equal.gold>rush.equal.gold);
 assert.deepEqual(rush.afterLesson.pass,['relay']);assert.deepEqual(skip.afterLesson.pass,[]);
 assert.equal(skip.list.orders.some(o=>o.type==='rescue'),true);
});
test('Runa przy ujęciu nie przyspiesza lekcji, za to daje zapas racji',()=>{
 const solo=run({care:false}),team=run({care:false,helper:true});
 assert.equal(team.afterLesson.hour,solo.afterLesson.hour);
 assert.equal(team.afterLesson.meal,17);assert.equal(solo.afterLesson.meal,9);
 assert.equal(team.equal.hour,solo.equal.hour);assert(team.equal.gold<solo.equal.gold);assert(team.equal.meal>solo.equal.meal);
});

test('Trasa nowej osady: po pięciu zleceniach dwóch pacjentów i równoległy powrót do ośmiu ludzi',()=>{
 const {stages}=sim({lesson:false,all:true});
 const j=Object.fromEntries(stages.map(s=>[s.label,s])),end=B.importSave(j.barrel.save);
 assert.deepEqual(end.completed.map(q=>q.progress.done),[3,2,1,1,2,3,3,1]);
 assert.equal(B.living(end).length,8);assert.equal(B.preview(end).offers.length,0);
 assert.equal(j.night.reserve.length,2);assert.equal(j.eight.reserve.length,0);
 assert.equal(j.eight.injuries.length,0);assert.equal(j.barrel.gold,76);assert.equal(j.barrel.hour,83);
});
test('Załoga po rozbiciu: odwrót nie wskrzesi postaci, pomoc pozwoli wrócić nawet po kolejnej porażce',()=>{
 const {stages}=require('./disaster.cjs').disaster(true);
 assert.deepEqual(stages.map(x=>x.progress.done),[1,0,1,3]);
 assert.deepEqual(stages.map(x=>x.people.length),[0,0,0,3]);
 for(const row of stages)assert(B.importSave(row.save).home.jobs);
});
test('Spóźniona wyprawa: bez placu też zdążę na premię, gdy umowę odkryję później',()=>{
 const c=run({}),school=run({care:false}),direct=run({direct:true});
 assert.equal(c.meet.save,direct.meet.save);
 assert.deepEqual([direct.toll.hour,direct.seal.hour,direct.seal.bonus],[32,44,6]);
 assert.equal(direct.late.hour-school.late.hour,10);
 assert.deepEqual([direct.equal.gold,direct.equal.meal,direct.equal.debt,direct.equal.injuries.length],[72,6,0,1]);
 assert.equal(direct.equal.gold-school.equal.gold+school.equal.debt,11);
});
