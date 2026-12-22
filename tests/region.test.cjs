'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const B=require('../campaign/core.cjs');
const offers=require('../campaign/data/contracts.json');
const field=require('../battle/data/field.json');
const {assets}=require('../tools/build.cjs');
const {region}=require('./region.cjs');
const {disaster}=require('./disaster.cjs');
test('all regional offers completed from new company, including eight vs eight; every checkpoint reloads',()=>{
 const {start,stages}=region();
 assert.deepEqual(new Set(stages.map(s=>s.label)),new Set(offers.map(s=>s.id)));
 assert.deepEqual(stages.map(s=>s.progress.done),[3,1,2,1,2,1,1,1]);
 const last=stages.at(-1);
 assert.equal(last.people.length,8);
 assert.equal(last.hour,75);assert.equal(last.gold,50);
 for(const [i,s] of stages.entries()){
  const state=B.importSave(s.save);
  assert.equal(state.seed,start.seed);
  assert.equal(state.completed.length,i+1);
  assert.equal(state.gold,s.gold);
  assert.equal(B.exportSave(state),s.save);
 }
 assert.equal(B.preview(B.importSave(last.save)).offers.length,0);
});
test('rebuild without replacing any dead ID or losing a second opportunity after defeat',()=>{
 const {stages}=disaster();
 assert.deepEqual(stages.map(x=>x.progress.done),[0,0,1,1]);
 assert.deepEqual(stages.map(x=>x.people.length),[0,0,0,3]);
});
test('each differentiated recovery offers two depicted parcels and matches region data',()=>{
 const icons=assets().icons;
 const jobs=offers.filter(x=>x.missionId==='recover');
 const arrangements=new Set();
 for(const job of jobs){
   const m=field.variants?.[job.id]||field.missions[job.missionId];
   assert.equal(m.parcels.length,job.total);
   for(const p of m.parcels)if(p.icon)assert(Object.hasOwn(icons,p.icon));
   arrangements.add(m.gates.player+':'+m.parcels.map(p=>p.at).join('-'));
 }
 assert.equal(arrangements.size,jobs.length);
});
test('book of contracts reads the historical record without changing the save',()=>{
 const {ledger}=require('../app/book.cjs');
 const paint=require('../app/art.cjs').createArt(assets());
 for(const path of [region(),disaster()]){
    const last=path.stages.at(-1),state=B.importSave(last.save);
    const html=ledger(state,paint);
    assert.doesNotMatch(html,/NaN|undefined|\[object Object\]/);
    assert.equal((html.match(/data-contract=/g)||[]).length,path.stages.length);
    assert.equal(B.exportSave(state),last.save);
 }
});
