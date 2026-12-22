'use strict';
// Build two genuine campaign states. Both begin with ordinary hires, travel and combat.
// Use from the root of the source archive. No editing receipts, inventory or costs.
const a=require('node:assert/strict'),A=require('../battle/core.cjs'),B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),fc=require('../platform/forecast.cjs');
 
function from(seed,orders){
 let g=F.open(B.create({name:seed===530?'Miejsca przy ogniu':'Pod wspólną banderą',seed,homeMode:'mobile',stewardship:true}));
 for(const c of orders){
   if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),c);
   g=F.transition(g,c);
 }
 if(g.campaign.report)g=F.transition(g,{type:'closeReport'});
 g=F.transition(g,{type:'travel',to:'home'});
 while(g.campaign.travel){
   a.equal(g.campaign.paused,false);
   g=F.transition(g,{type:'tick',hours:1});
 }
 return g;
}
function firstHome(){
 let g=from(246013,require('./fixtures/druga-sesja.json'));
 for(const cmd of [{type:'waitHour'},...['miran','lena','dobek'].map(stay=>({type:'swapHome',stay})),{type:'houseCollect'}])g=F.transition(g,cmd);
 a.equal(g.campaign.hour,16);return g.campaign;
}
function cases(){
 const seat=from(530,require('./diag/rodziny.cjs').compare()[2].orders).campaign;
 a.deepEqual(seat.completed[0].fordSummary.groups,[2]);
 a.equal(B.preview(seat,{type:'maryna'}).canJoin,true);
 let g=F.open(firstHome());
 for(const cmd of [{type:'deck',op:'build',kind:'yard'},{type:'yardTrain',id:'lena',skill:'relay'}])g=F.transition(g,cmd);
 const s=g.campaign, comparison=fc.conflict(s,B.preview(s,{type:'jobs'}));
 a.equal(s.hour,18);a.deepEqual(comparison.first,{at:44,hp:10});a.deepEqual(comparison.second,{at:30,hp:2});
 return {'Miejsce-przy-ogniu.json':B.exportSave(seat),'Dwie-prace.json':B.exportSave(s)};
}
module.exports={cases,firstHome};
if(require.main===module)for(const [k,v] of Object.entries(cases())){
 const c=B.importSave(v);
 console.log(k,c.name,c.hour,c.gold,c.rations,c.home.crew);
}

