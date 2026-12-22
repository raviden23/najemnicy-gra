'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs');
const first=require('../fixtures/druga-sesja.json');a.equal(first.length,69);
const roster=s=>B.living(s).map(u=>[u.id,u.startSlot,u.hp,u.equipment.durability,u.injury,u.skills]);
const snap=s=>({hour:s.hour,gold:s.gold,rations:s.rations,clasp:s.cargo.buckle,place:s.place,roster:roster(s),reserve:s.home.crew,care:s.home.jobs?.care,lesson:s.home.work.lesson});
const quote=(s,id)=>B.preview(s,{type:'train',id,skill:'relieve'});
function prepare(learn=true){
 let g=F.open(B.create({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true,growth:'history'})),orders=[],timeline={};
 const go=c=>{
  if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),c);
  g=F.transition(g,c);orders.push(c);
 };
 const until=h=>{while(g.campaign.hour<h)go(g.campaign.paused?{type:'waitHour'}:{type:'tick',hours:1});};
 for(const c of first){const b=g.battle;go(c);if(b&&!g.battle)break;}
 timeline.first={ ...snap(g.campaign),report:g.campaign.completed.at(-1),qualifications:['lena','miran'].map(id=>[id,g.campaign.completed.at(-1).units.find(u=>u.id===id).marks])};
 go({type:'closeReport'});go({type:'travel',to:'home'});until(g.campaign.hour+g.campaign.travel.duration);
 timeline.meeting={...snap(g.campaign),quotes:['lena','miran'].map(id=>[id,quote(g.campaign,id)])};
 go({type:'swapHome',stay:'lena'});go({type:'houseCollect'});until(g.campaign.hour+1);
 timeline.preTraining={...snap(g.campaign),price:quote(g.campaign,'lena')};
 a.equal(timeline.preTraining.care.lena,1);
 a.equal(timeline.preTraining.price.reason,null);
 for(const id of ['miran','dobek'])go({type:'swapHome',stay:id});
 if(learn)go({type:'train',id:'lena',skill:'relieve'});
 else until(g.campaign.hour+timeline.preTraining.price.hours);
 timeline.afterTraining=snap(g.campaign);
 if(learn){
  a(g.campaign.roster.lena.skills.includes('relieve'));
  a.equal(g.campaign.home.jobs.care.lena,1);
 }
 until(40);
 timeline.afterCare=snap(g.campaign);
 a.equal(g.campaign.roster.lena.hp,10);
 for(const id of ['lena','miran','dobek'])go({type:'fieldJoin',id});
 go({type:'sell',itemId:'salvage'});
 go({type:'repair',id:'lena'});
 timeline.out=snap(g.campaign);
 return {g,orders,timeline};
}
if(require.main===module)for(const y of [true,false]){
 const x=prepare(y);
 console.log(JSON.stringify({learn:y,...x.timeline,orders:x.orders}));
}
module.exports={prepare,snap,roster};
