'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {meeting,stock}=require('./meeting.cjs');
test('Po młynie: to samo miejsce spotkania, położenie trzech osób i cena czasu, inny skład po obu stronach',()=>{
 const [stay,park,care]=['stay','park','care'].map(p=>meeting(p));
 const step=(p,s)=>p.stages.find(t=>t.label===s);
 for(const p of [stay,park,care]){
   const u=step(p,'before toll'),v=step(p,'after toll');
   assert.deepEqual([u.hour,v.hour,v.gold,v.rations,v.progress.done],[54,55,54,4,2]);
   assert.deepEqual(u.battle.roster.slice(0,3),[['ira','B3'],['dobek','B4'],['lena','B6']]);
 }
 assert.deepEqual(step(stay,'after toll').team,step(park,'after toll').team);
 assert.deepEqual(step(care,'before toll').house,[['miran',1,7]]);
 assert.deepEqual(step(care,'after toll').house,[['miran',10,0]]);
 assert.equal(step(care,'after toll').team.filter(u=>u[4]).length,0);
 assert.equal(step(park,'after toll').team.filter(u=>u[4]).length,2);
 assert.deepEqual([stay,park,care].map(p=>step(p,'before toll').battle.roster.length),[8,8,6]);
 assert.deepEqual([stay,park,care].map(p=>step(p,'after toll').fuel),[10,2,2]);
 assert.deepEqual([stay,park,care].map(p=>step(p,'after toll').food),[0,6,0]);
});
test('Brodowe ujęcie bez ugody: po dwóch pobraniach chcę leczyć, ruszać czy mieć zapas?',()=>{
 assert.deepEqual(stock().map(r=>[r.hour,r.fuel,r.food,r.lena,r.canMove,r.cost]),
 [[27,2,6,10,false,6],[27,7,3,10,true,6],[27,12,0,3,true,6]]);
});
