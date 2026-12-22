'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const F=require(root+'/app/flow.cjs'),X=require(root+'/battle/field.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const initial=fs.readFileSync(path.join(__dirname,'wejscie.json'),'utf8'),t=require('./tasmy.json');
const eq=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b),exp=g=>B.exportSave(g.campaign);
const read=g=>({hour:g.campaign.hour,place:g.campaign.place,home:g.campaign.home.place,trip:g.campaign.home.travel,care:g.campaign.home.jobs.care,gold:g.campaign.gold,rations:g.campaign.rations,
 field:B.living(g.campaign).map(u=>[u.id,u.hp,u.injury,u.startSlot,u.equipment]),crew:g.campaign.home.crew,result:g.campaign.completed.at(-1)});
const pos=b=>b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.saved,u.ready]);
function play(policy,mode){
 const course=32;
 const startA=t.cel,startB=t.pilne,common=t.wspolne;
 let g=F.recover(initial),orders=[],beats=[],frames={},dis=[],last=null;
 const go=c=>{const b=g.battle;if(b){a(A.legal(b).some(x=>eq(x,c)));if(b.side==='enemy')a.deepEqual(A.choose(b),c);}
   g=F.transition(g,c);orders.push(c);
   if(b){const q=g.battle??A.dispatch(b,c);beats.push({job:b.offerId,r:b.round,k:b.step,cmd:c,pre:pos(b),after:pos(q),progress:q.progress,parcels:q.parcels});last=q;}
 };
 const clock=()=>{if(g.campaign.paused)go({type:'pause',paused:false});go({type:'tick',hours:1});};
 const until=f=>{for(let i=0;f();i++){a(i<40);clock();}};
 const hold=b=>b.round===1&&A.legal(b).find(c=>c.type==='move'&&((c.actor==='dobek'&&c.to==='D2')||(c.actor==='miran'&&c.to==='D6')));
 const work=b=>{
  const L=A.legal(b);
  if(b.side==='enemy')return A.choose(b);
  if(b.offerId==='road-toll')return hold(b)||L.find(c=>c.type==='rescue')||L.find(c=>c.type==='guard');
  const ps=b.parcels.filter(x=>!x.delivered),gate=X.mission(b).gates.player;
  const score=c=>{
   const u=A.unit(b,c.actor),v=A.unit(b,c.target),own=ps.find(x=>x.carrier===u?.id);
   if(c.type==='retreat')return b.progress.done?2800:-999;
   if(c.type==='rescue')return 2600;
   if(c.type==='deliver')return 1900;
   if(c.type==='pickup')return 1700;
   if(c.type==='handoff'&&own&&X.dist(v.at,gate)<X.dist(u.at,gate))return 1640;
   if(c.to&&own&&X.dist(c.to,gate)<X.dist(u.at,gate))return 1500-25*X.dist(c.to,gate);
   if(c.type==='attack')return 940-v.hp;
   if(c.to&&ps.some(x=>x.at)&&u.hp>1){
    const parcels=ps.filter(x=>x.at);
    const before=Math.min(...parcels.map(x=>X.dist(u.at,x.at))),after=Math.min(...parcels.map(x=>X.dist(c.to,x.at)));
    if(after<before)return 1150-25*after;
   }
   return c.type==='guard'?480:0;
  };
  return L.map((x,i)=>[x,score(x),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0];
 };
 const run=()=>{for(let i=0;g.battle;i++){a(i<180);go(work(g.battle));}};
 let diverged=false;
 function checkpoint(){
  const s=g.campaign,v=B.preview(s,{type:'jobs'});
  return {...read(g),goal:s.home.work.reserveFuelTo,fuelLevel:s.home.jobs.levels.fuel,fuel:s.home.fuel,
   medicine:v.tasks.filter(t=>['fuel','care'].includes(t.id)).map(t=>[t.id,t.target,t.priority,t.workers]),
   roster:Object.fromEntries(['miran','dobek','lena'].map(id=>[id,[s.roster[id].hp,s.home.jobs.care[id]??0]]))};
 }
 frames.healing=[checkpoint()];
 for(const c of policy==='pilne'?startB:startA){
  go(c);
  frames.healing.push(checkpoint());
 }
 frames.afterRepair=read(g);
 for(const c of common){
  if(c.type==='moveHome'){frames.depart=read(g);if(mode.startsWith('bez-domu'))continue;}
  if(c.type==='fieldJoin'&&c.id==='lena')break;
  // B29 waits at the arrived mill after the second report; handle that from the clock and meeting explicitly.
  if(c.type==='closeReport'&&g.campaign.completed.at(-1).offerId==='sealed-recovery')break;
  if(g.battle){
   const b=g.battle,L=A.legal(b);
   if((b.side==='enemy'&&!eq(c,A.choose(b)))||!L.some(x=>eq(x,c))){
    dis.push({wanted:c,job:b.offerId,k:b.step,r:b.round,legal:L,actual:b.side==='enemy'?A.choose(b):null,visible:pos(b)});run();diverged=true;
    continue;
   }
   go(c);continue;
  }
  if(Object.hasOwn(c,'actor')||c.type==='retreat')continue;
  if(c.type==='tick'&&g.campaign.paused){go({type:'waitHour'});continue;}
  if(c.type==='pause'&&c.paused===false&&!g.campaign.paused)continue;
  if(c.type==='begin'){
   until(()=>g.campaign.travel);
   frames[g.campaign.undertaking.offerId+'-pre']=read(g);
  }
  if(c.type==='closeReport'&&g.campaign.report)frames[g.campaign.completed.at(-1).offerId+'-post']=read(g);
  go(c);
 }
 if(g.battle)run();
 frames.second=read(g);
 a.equal(frames.second.result.offerId,'sealed-recovery');
 if(g.campaign.report)go({type:'closeReport'});
 if(!mode.startsWith('bez-domu')){
  until(()=>g.campaign.home.travel);
  a.equal(g.campaign.home.place,'mill');
  if(mode!=='lena-zostaje'&&g.campaign.home.crew.includes('lena'))go({type:'fieldJoin',id:'lena'});
  if(g.campaign.home.stock.food)go({type:'houseCollect'});
 }
 frames.meeting=read(g);
 if(mode==='naprawa'){
  const cost=B.preview(g.campaign,{type:'repairSquad'}).cost;
  if(cost<=g.campaign.gold)go({type:'repairSquad',cost});else frames.unaffordable=cost;
 }
 if(['inna-pozycja','bez-domu-szyk','lena-zostaje'].includes(mode)){
  go({type:'place',id:'nera',slot:0});
 }
 frames.preThird=read(g);
 let blocked=null;
 try{
  go({type:'accept',offerId:'first-recover'});until(()=>g.campaign.travel);
  if(mode==='koleina'){go({type:'begin',houseTrace:true});}
  else go({type:'begin'});
  frames.pending=g.campaign.pending;
  run();
 }catch(e){if(!e.code)throw e;blocked=e.code;}
 frames.final=read(g);
 return {course,policy,mode,initial,orders,beats,frames,dis,blocked,save:g.battle?null:exp(g)};
}
for(const policy of ['cel','pilne'])for(const mode of ['zwykly','inna-pozycja','bez-domu-szyk','lena-zostaje'])console.log(JSON.stringify(play(policy,mode)));

{
 let g=F.recover(initial),orders=[],results=[];
 for(const c of t.B95){
   const b=g.battle;
   if(b){a(A.legal(b).some(x=>eq(x,c)));if(b.side==='enemy')a.deepEqual(A.choose(b),c);}
   g=F.transition(g,c);orders.push(c);
   if(b&&!g.battle)results.push(g.campaign.completed.at(-1));
 }
 a.equal(results[1].progress.done,1);a.equal(results[1].punctual,6);
 console.log(JSON.stringify({reference:'B95-litera',orders,results,save:B.exportSave(g.campaign)}));
}
