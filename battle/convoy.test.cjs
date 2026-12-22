'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const convoy=require('./convoy.cjs'),field=require('./field.cjs'),core=require('./core.cjs'),{fixture}=require('./example.cjs');
const synthetic=(round,positions)=>({
  missionId:'ford',offerId:'first-ford',terrainId:'crossing',round,units:[],progress:{done:0,total:3},
  convoy:{families:positions.map((at,i)=>({at,no:i+1,done:false})),last:null},
});
test('all three current fords open the moving convoy; legacy is R5, D3 and has no fordSummary',()=>{
 for(const offerId of ['first-ford','second-ford','southern-ford']){
  for(const classicFord of [false,true]){
   const b=core.create({...fixture(),offerId,...(classicFord?{classicFord}:{})});
   a.equal(!!b.convoy,!classicFord);a.equal(field.mission(b).limit,classicFord?5:8);
   if(classicFord)a.deepEqual(field.objectives(b),['D3']);
   const r=core.result(core.dispatch(b,{type:'retreat'}));
   a.equal(r.outcome,'retreat');a.deepEqual(r.progress,{done:0,total:3});
   if(classicFord)a(!Object.hasOwn(r,'fordSummary'));
   else {const {groups,...facts}=r.fordSummary;a.deepEqual(facts,{lastRound:1,clocked:0,cleared:0,stranded:3,enemyCleared:false});a.deepEqual(groups,[]);}
  }
 }
});
test('a clear R6 starts now and carries only two of three before dusk, with pure forecast',()=>{
 const state=synthetic(6,['E5','B4','C4']),before=JSON.stringify(state);
 a.equal(convoy.clearProjection(state).projected,2);a.equal(JSON.stringify(state),before);
 const r=convoy.progressWithoutEnemy(state);
 a.equal(state.round,8);a.equal(state.progress.done,2);a.equal(r.start,6);
 a.deepEqual(r.remaining,[{no:2,at:'E3',channel:'time'}]);a.match(convoy.duskText(r),/zabrakło czasu/);
 a(r.events.some(e=>e.round===6&&e.type==='familyCross'));
});
test('an unarrived family can depart after combat; a sealed bank never counts as passage',()=>{
 const b=synthetic(2,['C4']),r=convoy.progressWithoutEnemy(b);
 a.equal(b.progress.done,3);a.equal(r.events.find(e=>e.no===3).round,3);a.equal(b.round,6);
 const land=field.data.terrains.crossing,original=land.blocked;
 try{
  land.blocked=[...original,...convoy.bank];
  const blocked=synthetic(6,['E5','B4','C4']),r=convoy.progressWithoutEnemy(blocked);
  a.equal(blocked.progress.done,0);a(r.remaining.every(x=>x.channel==='route'));a.equal(r.remaining.length,3);
 }finally{land.blocked=original;}
});
