'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const B=require('../core.cjs'),P=require('../proof/b5.cjs'),R=require('../proof/b3.cjs');
const run=(s,...moves)=>moves.reduce(B.dispatch,s);
test('home occupancy is independent of the field; reserve cannot satisfy army minimum',()=>{
 const base=run(B.create({settlement:'legacy',name:'B5',seed:246013}),{type:'hire',id:'ira'},{type:'swapHome',stay:'ira'});
 a.deepEqual(base.home.crew,['ira']);a.equal(B.living(base).length,2);
 a.throws(()=>run(base,{type:'accept',offerId:'first-ford'}),{code:'NEED_RECRUIT'});
 const rebuilt=run(base,{type:'fieldJoin'},{type:'accept',offerId:'first-ford'});
 a.equal(B.living(rebuilt).length,3);
 a.equal(B.preview(rebuilt,{type:'wages'}).wages,6);
 a.equal(B.preview(base,{type:'wages'}).wages,6);
});
test('same world and same field actions give identical results except timing or actual upkeep',()=>{
 const x=P.sample();
 a.deepEqual(x.deadlineWithTrialFixed.result,{done:1,total:2});
 a.deepEqual(x.deadlineWithTrialMobile.result,{done:1,total:2});
 a.equal(x.deadlineWithTrialFixed.actualBonus,0);
 a.equal(x.deadlineWithTrialMobile.actualBonus,6);
 a.deepEqual(x.deadlineWithTrialMobile.commands,x.deadlineWithTrialFixed.commands);
 a.equal(x.productiveFixed.timeAtMill-x.productiveMobile.timeAtMill,2);
 a.deepEqual(x.productiveFixed.fort,x.productiveMobile.fort);
 a.equal(x.simultaneous.homeETA,18);
 a.equal(x.resumed.homeETA,13);
});
test('without fuel home cannot move and field travel stays available',()=>{
 const base=B.create({settlement:'legacy',name:'B5',seed:3});
 let s=run(base,{type:'moveHome',to:'mill'},{type:'tick',hours:20});
 a.equal(s.home.fuel,0);a.equal(s.home.place,'mill');a.equal(s.paused,true);
 a.throws(()=>run(s,{type:'moveHome',to:'ford'}),{code:'HOUSE_MOVE'});
 a.throws(()=>run(s,{type:'hire',id:'ira'}),{code:'NOT_HOME'});
 s=run(s,{type:'travel',to:'mill'},{type:'tick',hours:10});
 a.equal(s.place,'mill');
 a.equal(run(s,{type:'hire',id:'ira'}).roster.ira.name,'Ira');
});
test('wipe with no resources at other bank rebuilds separate from the currently moving house',()=>{
 let lost=R.actualCollapse(true).state;
 lost=run(lost,{type:'moveHome',to:'north'});
 const first=R.shortRelief(R.go(lost,'relief-1'),true).state;
 a.equal(first.home.travel.elapsed,2);
 a.equal(first.home.place,'home');
 a.equal(first.place,'south');a.equal(first.gold,26);
 const after=R.recruitLocally(first);
 a.equal(B.living(after).length,3);
 a.equal(after.home.travel.elapsed,2);
});
