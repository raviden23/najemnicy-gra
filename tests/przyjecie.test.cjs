'use strict';
// Genuine, replayed single-family outcomes. No fabricated entries or settlements.
const a=require('node:assert/strict'),test=require('node:test'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),A=require('../battle/core.cjs');
const branches=require('./diag/rodziny.cjs').compare();
function after(num,mode='mobile'){
 const path=branches[num];
 let g=F.open(B.create({name:'Próba wsparcia',seed:num>=2?530:246013,homeMode:mode,stewardship:true}));
 for(const q of path.orders){if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),q);g=F.transition(g,q);}
 const c=B.importSave(B.exportSave(g.campaign));
 a.deepEqual(c.completed.at(-1).fordSummary.groups,path.crossed);
 return B.dispatch(c,{type:'closeReport'});
}
function home(num,mode){
 const c=B.dispatch(after(num,mode),{type:'travel',to:'home'});
 return B.dispatch(c,{type:'tick',hours:c.travel.duration});
}
const admission=c=>B.preview(c,{type:'maryna'});
for(const mode of ['mobile','fixed']){
 test('Dwie różne pojedyncze rodziny przy tej samej wypłacie · '+mode,()=>{
   const one=home(0,mode),two=home(2,mode);
   a.equal(one.completed.at(-1).payout,two.completed.at(-1).payout);
   a.deepEqual(one.completed.at(-1).fordSummary.groups,[1]);a.deepEqual(two.completed.at(-1).fordSummary.groups,[2]);
   a.equal(admission(one).canJoin,false);a.throws(()=>B.dispatch(one,{type:'joinMaryna'}),{code:'MARYNA_UNAVAILABLE'});
   a.equal(admission(two).canJoin,true);
   a.throws(()=>B.dispatch(after(2,mode),{type:'joinMaryna'}),{code:'NOT_HERE'});
   const admitted=B.dispatch(two,{type:'joinMaryna'}),s=B.importSave(B.exportSave(admitted));
   a.deepEqual(B.living(s),B.living(two));
   a.equal(B.preview(s).mealSize,B.preview(two).mealSize+1);
   a(B.preview(s,{type:'jobs'}).people.some(o=>o.id==='maryna'));
   a.equal(admission(s).canJoin,false);
   a.throws(()=>B.dispatch(s,{type:'releaseMaryna'}));
   const dismissed=B.dispatch(s,{type:'releaseMaryna',confirm:true});
   a.equal(admission(B.importSave(B.exportSave(dismissed))).canJoin,false);
   a.throws(()=>B.dispatch(dismissed,{type:'joinMaryna'}));
   let capacity=s;for(const id of ['miran','lena'])capacity=B.dispatch(capacity,{type:'swapHome',stay:id,join:null});
   a.throws(()=>B.dispatch(capacity,{type:'swapHome',stay:'ira',join:null}),{code:'HOUSE_CREW'});
 });
}
test('Dawny zapis v9 bez osadniczki: oblicz pomoc także z posiłkiem całej rezerwy',()=>{
 const raw=require('./fixtures/v9-brak-racji.json');a.equal(raw.version,9);
 const s=B.importSave(JSON.stringify(raw)),v=B.preview(s);
 a.equal(s.hour,223);a.equal(s.gold,0);a.equal(s.rations,4);a.equal(s.home.crew.length,3);
 a.equal(v.mealSize,6);a.equal(s.maryna,null);
 a(v.recovery);a(v.offers.some(o=>o.id.startsWith('relief-')));
 a(v.offers.filter(o=>!o.id.startsWith('relief-')).every(o=>o.journey.rations===6));
});
