'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),{conflict,projection}=require('../platform/forecast.cjs');
const R=require('./rota.cjs');
const atLesson=()=>B.importSave(R.sim({run:false}).stages.find(x=>x.label==='rota').save);
const jobs=c=>B.preview(c,{type:'jobs'});
const wait=(c,n)=>{let g=F.open(c);for(let i=0;i<n;i++)g=F.transition(g,{type:'waitHour'});return g.campaign;};
test('Opieka a nauka: zapowiedź obu porządków zgadza się z odtworzeniem tego samego postoju',()=>{
 const c=atLesson(),saved=B.exportSave(c),off=B.dispatch(c,{type:'priority',job:'care',level:0});
 const {name,first,second,level}=conflict(c,jobs(c));
 assert.equal(name,'Lena');assert.equal(level,0);
 assert.deepEqual(first,{at:34,hp:10});assert.deepEqual(second,{at:26,hp:3});
 assert.deepEqual(conflict(off,jobs(off)).second,first);
 assert.equal(B.exportSave(c),saved);
 for(const [start,point] of [[c,first],[off,second]]){
   const last=wait(start,point.at-start.hour-1);
   assert(last.home.work.lesson);
   const end=wait(last,1);
   assert.equal(end.home.work.lesson,null);assert.equal(end.roster.lena.hp,point.hp);
   assert.equal(conflict(end,jobs(end)),null);
 }
});
test('Zapowiedź nie wznawia czasu po wcześniejszym ostrzeżeniu',()=>{
 const c=atLesson(),stop=projection(c,jobs(c));
 assert.equal(stop.hour,22);assert(stop.stopped);assert.equal(stop.debt,0);
 const off=B.dispatch(c,{type:'priority',job:'care',level:0});
 // A single boundary test for a missing meal; all other fields from real play.
 const limit={...off,rations:0};
 const next=projection(limit,jobs(limit));assert(next.early&&next.stopped&&next.debt>0);
 assert.equal(next.hour,24);
 assert.equal(wait(limit,10).arrears,next.debt);
 assert.equal(conflict(limit,jobs(limit)),null);
});
