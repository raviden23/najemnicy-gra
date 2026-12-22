'use strict';
// These are action sequences, not tests of first-time comprehension.
const a=require('node:assert/strict'),test=require('node:test');
const A=require('../battle/core.cjs'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),L=require('../battle/escort-view.cjs');
const samples=[['03a',require('./first-session.json'),['1 → C4','1,2 → F3 · 3 → E4']],['03b',require('./fixtures/druga-sesja.json'),['1 → C4','1,2 → C4','1,2,3 → E3','1,2,3 → F3']]];
for(const [label,events,expected] of samples)test(label+' · gdzie prowadzi ruch, nie przyszła odpowiedź',()=>{
 let g=F.open(B.create({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true}));
 const notices=[];
 for(const c of events){
   const b=g.battle;
   if(b?.side==='enemy')a.deepEqual(A.choose(b),c);
   if(b?.side==='player'&&c.to){
     const before=JSON.stringify(b),now=L.steps(b),u=A.unit(b,c.actor);
     const proposal=L.project(b,u,c,now);
     a.equal(JSON.stringify(b),before,'preview must not commit, consume a trace, or draw a roll');
     a.equal(L.project(b,u,{...c,actor:'not-selected'},now),null);
     if(proposal){
       a.equal(proposal.key,c.to);
       a.equal(proposal.detail.startsWith('Po ruchu, przed reakcją: '),true);
       notices.push(proposal.detail.split(': ')[1]);
       if(c.type==='move'||c.type==='return'){
          const after=F.transition(g,c).battle;
          if(after?.round===b.round&&after.step===b.step+1)a.deepEqual(proposal.next,L.steps(after));
       }
     }
   }
   g=F.transition(g,c);if(b&&!g.battle)break;
 }
 a.deepEqual(notices,expected);
 const r=g.campaign.completed[0];
 a.equal(r.rounds,7);a.deepEqual(r.fordSummary.groups,[1,2,3]);a.equal(r.fordSummary.clocked,3);
 a.equal(r.fordSummary.enemyCleared,false);
});

