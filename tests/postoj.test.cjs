'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),fc=require('../platform/forecast.cjs'),rally=require('../platform/rally.cjs');
const {firstHome}=require('./road-cases.cjs');
const start=firstHome();
const apply=(s,cmd)=>F.transition(F.open(s),cmd).campaign;
const tick=(s,h)=>{let n=s;while(n.hour<h){const t=n.hour;n=apply(n,{type:'waitHour'});a.equal(n.hour,t+1);}return n;};
test('Trójka bez urazu to nie trójka gotowa do zabrania z izby',()=>{
 const dates=rally.plan(start).targets;
 a.deepEqual(dates.map(x=>x.at),[32,40]);
 const turn=tick(start,32);
 a.deepEqual(rally.idle(turn),['miran','dobek']);
 a.equal(turn.roster.lena.hp,2);
 const permit=apply(start,{type:'wardPay'}),rushed=apply(tick(permit,32),{type:'priority',job:'fuel',level:2});
 a.deepEqual(rally.freeNow(rushed),[]);
 a.equal(rally.lineUp(rushed).count,3);
 a.deepEqual(rally.idle(rushed),[]);
});
test('Zapracowana Tola: dwie prognozy dla Leny w kolejce za Miranem i Dobkiem',()=>{
 let n=apply(start,{type:'deck',op:'build',kind:'yard'});
 n=apply(n,{type:'yardTrain',id:'lena',skill:'relay'});
 const projects=B.preview(n,{type:'jobs'}),fork=fc.conflict(n,projects);
 a.equal(projects.tasks.find(x=>x.id==='teach').reason,'short');
 a.deepEqual(fork.first,{at:44,hp:10});a.deepEqual(fork.second,{at:30,hp:2});
 const save=B.exportSave(n);
 for(const [s,expect] of [[n,fork.first],[apply(n,{type:'priority',job:'care',level:fork.level}),fork.second]]){
   const pre=tick(s,expect.at-1);a.equal(pre.home.work.lesson.id,'lena');
   const last=tick(pre,expect.at);a.equal(last.home.work.lesson,null);
   a.equal(last.roster.lena.hp,expect.hp);a(last.roster.lena.skills.includes('relay'));
 }
 a.equal(save,B.exportSave(n));
});

