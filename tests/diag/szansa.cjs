'use strict';
const path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),f=require(root+'/battle/field.cjs');
const raw=require('./ostatni-krok.cjs').run();
const row=n=>raw.rows.find(x=>x.frame===n);
const before=n=>raw.orders.slice(0,row(n).index);
const people=c=>Object.values(c.roster).filter(u=>!u.dead).map(u=>[u.id,u.hp,u.equipment.durability,u.injury]);
const balance=c=>({hour:c.hour,place:c.place,gold:c.gold,rations:c.rations,arrears:c.arrears,people:people(c)});
function run(mode){
 let g=F.recover(raw.save),orders=[],events=[];
 const go=c=>{
  const b=g.battle;
  orders.push(c);g=F.transition(g,c);
  if(b){const end=g.battle||A.dispatch(b,c);events.push(...end.feed.slice(b.feed.length));}
 };
 const auto=()=>{while(g.battle?.side==='enemy')go(A.choose(g.battle));};
 const choose=(actor,type,arg)=>{
   const c=A.legal(g.battle).find(c=>c.type===type&&(!actor||c.actor===actor)&&(!arg||[c.to,c.target,c.parcel].includes(arg)));
   a(c,JSON.stringify({actor,type,arg}));go(c);auto();
 };
 for(const c of before(mode==='earlier'?73:75))go(c);
 let intervention=null,route=null;
 if(mode==='now')choose(null,'retreat');
 if(mode==='actual')for(const c of raw.orders.slice(row(75).index))go(c);
 if(mode==='earlier'){
  choose('miran','guard'); // one earlier alternative: do not make D35's last attack.
  choose('nera','attack','foe:1');choose('miran','attack','foe:2');
  choose('dobek','guard');choose('nera','attack','foe:1');a(!g.battle);
 }
 if(['physical','clear'].includes(mode)){
  const b=g.battle,c=row(75).c;
  // Exactly one counterfactual. Ordinary dispatch on the unmodified copy gives
  // the next RNG state for this SAME command; its hit/miss cannot alter RNG usage.
  const real=A.dispatch(b,c),forced=A.attackBranches(b,c).find(x=>x.hit==='full').b;
  intervention={round:b.round,step:b.step,c,from:real.feed.at(-1).hit,to:'full',actualRoll:real.feed.at(-1).roll,fullChance:A.preview(b,c).odds.full};
  g={...g,battle:{...forced,seed:real.seed}};orders.push({...c,counterfactual:'full'});events.push(...forced.feed.slice(b.feed.length));
  auto();
  choose('dobek','move','D1');choose('dobek','pickup','seal');
  if(mode==='clear')choose('miran','attack','foe:2');
  else{
   choose('miran','disengage','B4');
   a.equal(g.battle.round,7);
   const carrier=A.unit(g.battle,'dobek');
   a(!f.routes(g.battle,carrier).B3);
   const blocker=A.unit(g.battle,'nera').at;
   choose('nera','move','C2');choose('nera','guard');
   route={blocker,from:carrier.at,to:'B3',finalReply:events.filter(e=>e.type==='attack').at(-1),
     ...f.routes(g.battle,A.unit(g.battle,'dobek')).B3};
   a.equal(route.cost,3);
   choose('dobek','move','B3');choose('dobek','deliver');a(!g.battle);
  }
 }
 const report=g.campaign.completed.at(-1),atMill=balance(g.campaign),entryIndex=orders.length;
 a.equal(report.offerId,'first-recover');a.equal(report.progress.done,['clear','physical','earlier'].includes(mode)?2:1);
 go({type:'closeReport'});const quote=B.preview(g.campaign,{type:'travel',to:'home'});
 go({type:'travel',to:'home'});
 while(g.campaign.travel){
  if(g.campaign.paused)go({type:'pause',paused:false});
  go({type:'tick',hours:1});
 }
 const atHome=balance(g.campaign);a.equal(atHome.place,g.campaign.home.place);
 return {mode,intervention,route,report,atMill,quote,atHome,battleOrders:orders.slice(0,entryIndex),returnOrders:orders.slice(entryIndex),events};
}
if(require.main===module)for(const mode of ['now','actual','physical','clear','earlier'])console.log(JSON.stringify(run(mode)));
module.exports={run};

