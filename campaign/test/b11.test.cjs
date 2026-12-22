'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),B=require('../core.cjs');
const R=require('../proof/b11.cjs'),{run,wait}=require('../proof/b6.cjs'),old=require('../proof/B11-archived-v6.json');
test('unmodified archived v6 underway lesson resumes once, without repricing a clasp',()=>{
 const s=B.importSave(JSON.stringify(old)), l=s.home.work.lesson;
 assert.equal(s.growth,'history');assert.equal(l.skill,'relay');assert.equal(l.elapsed,8);assert(s.paused);
 const resume=wait(s,12-l.elapsed), restored=B.importSave(B.exportSave(resume));
 assert.equal(restored.home.work.lesson,null);assert.equal(restored.cargo.buckle,s.cargo.buckle);
 assert.equal(restored.roster.ira.skills.filter(x=>x==='relay').length,1);assert.equal(restored.dispositions.training.length,1);
});
test('same Lena executes either real new order: in three modes, both skills and only one',()=>{
 const q=R.main();
 for(const type of ['history','practice','promotion']){
  assert(q[type].relieve.orders.some(o=>o.type==='relieve'));
  assert(q[type].relay.orders.some(o=>o.type==='relay'));
  assert.equal(q[type].relieve.result.progress.done,2);
  assert.equal(q[type].relay.result.progress.done,1);
 }
 const s=R.base('promotion');
 const learnt=run(s,{type:'promote',id:'lena',skill:'relieve'});
 assert.throws(()=>run(learnt,{type:'promote',id:'lena',skill:'relay'}),{code:'ALREADY_LEARNED'});
 assert.throws(()=>run(s,{type:'train',id:'lena',skill:'relay'}),{code:'GROWTH_MODE'});
 assert.equal(q.mentor.before.clasp,0);assert(q.mentor.field.orders.some(o=>o.type==='relieve'));
 assert(q.free.result.progress.done===2);assert(q.concurrent.during.elapsed>0);
});
test('history sees the real holder and rejects even a genuine win for someone without held; practice differs',()=>{
 const [h,p]=['history','practice'].map(R.base);
 assert.equal(B.preview(h,{type:'train',id:'olin',skill:'relieve'}).reason,'NO_HOLD');
 assert.equal(B.preview(p,{type:'train',id:'olin',skill:'relieve'}).reason,null);
 assert.equal(B.preview(h,{type:'train',id:'lena',skill:'relieve'}).reason,null);
 const dead=require('../proof/b3.cjs').actualCollapse(false).state;
 assert.throws(()=>run(dead,{type:'train',id:'ira',skill:'relay'}),{code:'BAD_UNIT'});
 assert.throws(()=>run(h,{type:'mentor',id:'lena',teacher:'ira',skill:'relay'}),{code:'DECK_BUSY'});
});
