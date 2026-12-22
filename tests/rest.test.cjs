'use strict';
// This test replays orders from D03a. It is not the independent D03b session.
const test=require('node:test'),a=require('node:assert/strict');
const F=require('../app/flow.cjs'),B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const inputs=require('./first-session.json');
const start={name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true};
function through(batch){
 let g=F.open(B.create(start)),used=[],skip=0;
 for(let i=0;i<inputs.length;i++){
  const c=inputs[i],b=g.battle;
  if(b?.side==='enemy')a.deepEqual(A.choose(b),c);
  if(b&&b.units.some(u=>u.side==='enemy'&&u.hp&&u.ready))a.deepEqual(F.standDown(b),[]);
  if(batch&&c.type==='guard'&&b?.round>=6&&F.standDown(b).length===3){
    const team=F.standDown(b);used.push([b.round,team.map(u=>u.id)]);
    a.deepEqual(team.map(u=>u.id),inputs.slice(i,i+3).map(cmd=>cmd.actor));
    a.throws(()=>F.transition(g,{type:'guardRemaining',round:b.round,step:b.step-1}),/STALE_ROUND/);
    let injured=structuredClone(b);injured.units.find(u=>u.side==='player').hp=0;
    a.deepEqual(F.standDown(injured),[]);
    g=F.transition(g,{type:'guardRemaining',round:b.round,step:b.step});skip+=2;i+=2;
    if(g.battle)a.equal(g.battle.round,b.round+1);
  }else g=F.transition(g,c);
 }
 a.equal(skip,batch?4:0);
 a.equal(g.battle,null);a.equal(g.campaign.gold,38);a.equal(g.campaign.hour,10);
 const report=g.campaign.completed.at(-1);a.equal(report.progress.done,3);a.equal(report.fordSummary.enemyCleared,false);
 return g;
}
test('B4: Dziennik 03a · sześć pojedynczych osłon i dwa świadome skróty dają ten sam zapis',()=>{
 a.equal(B.exportSave(through(true).campaign),B.exportSave(through(false).campaign));
});
test('Godz. 28→32, bez niechcianego posiłku: pauza na wspólnym postoju, nie wewnątrz usługi',()=>{
 let g=through(true);
 const act=cmd=>{g=F.transition(g,cmd);return g.campaign;};
 const one=()=>act({type:'tick',hours:1});
 act({type:'closeReport'});act({type:'travel',to:'home'});act({type:'tick',hours:6});
 for(const id of ['lena','miran'])act({type:'repair',id});
 act({type:'houseCollect'});
 for(const stay of ['ira','lena'])act({type:'swapHome',stay,join:null});
 let c=act({type:'train',id:'dobek',skill:'relay'});
 a.deepEqual([c.hour,c.gold,c.rations,c.roster.ira.hp,c.roster.lena.hp,c.home.jobs.care.lena],[28,9,12,10,9,4]);
 a(c.roster.dobek.skills.includes('relay'));
 act({type:'pause',paused:false});
 for(let i=0;i<9;i++)c=one();
 a.deepEqual([c.hour,c.gold,c.rations,c.paused,c.roster.lena.hp],[32,9,12,true,10]);
 a.equal(F.homeStop(c).id,'lena');a.equal(F.homeStop(c).code,'heal');
 a.equal(F.homeStop({...c,place:'ford'}),null);
 a.equal(F.homeStop({...c,travel:{to:'ford'}}),null);
 a.equal(F.homeStop({...c,home:{...c.home,travel:{to:'ford'}}}),null);
 act({type:'pause',paused:false});a.equal(one().hour,33);
});
test('Po dzienniku 03a: ten sam młyn, cztery drogi i dwa terminy wyjścia',()=>{
 const {route}=require('./after-first.cjs');
 for(const late of [true,false]){
   const variants=['switch','support','exposed'].map(mode=>route({mode,late}));
   a.equal(new Set(variants.map(r=>r.save)).size,1);
   const control=route({mode:'rescue',late});
   a.equal(control.beforeChoice,variants[0].beforeChoice);
   a.deepEqual([control.hour,control.gold,control.rations,control.done,control.people.length,control.people[0].hp],
     [late?47:43,29,8,1,4,1]);
   for(const r of variants)a.deepEqual([r.hour,r.gold,r.rations,r.done],[late?47:43,21,8,1]);
   a.deepEqual(variants.map(r=>[r.capacity,r.round,r.people.length,r.people.find(u=>u.id==='dobek')?.hp||0,r.leftDown]),
     [[2,1,4,10,false],[1,2,4,7,false],[1,2,3,0,true]]);
 }
});
