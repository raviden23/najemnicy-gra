'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs'),R=require(root+'/battle/reply.cjs');
function record(g){
 const s=g.campaign,v=B.preview(s);return {h:s.hour,m:s.gold,r:s.rations,place:s.place,home:s.home.place,fuel:s.home.fuel,crew:s.home.crew,people:Object.values(s.roster).filter(x=>!x.dead).map(u=>[u.id,u.hp,u.injury,u.startSlot,u.equipment,u.skills]),care:s.home.jobs.care,quay:s.quay,quayView:B.preview(s,{type:'quay'}),report:s.completed.at(-1),jobs:B.preview(s,{type:'jobs'}).log};
}
function engine(g){
 const orders=[],frames=[],s=()=>g.campaign,b=()=>g.battle;
 function go(type,d){const c=typeof type==='string'?{type,...d}:type;const pre=g.battle;
  if(pre){a(A.legal(pre).some(x=>JSON.stringify(x)===JSON.stringify(c)));if(pre.side==='enemy')a.deepEqual(A.choose(pre),c);}
  g=F.transition(g,c);orders.push(c);
  if(pre){const z=g.battle??A.dispatch(pre,c);frames.push({side:pre.side,r:pre.round,k:pre.step,c,pre:units(pre),post:units(z),progress:z.progress,feed:z.feed.slice(pre.feed.length)});}
 }
 function tick(){if(s().paused&&s().undertaking&&!s().travel)go('pause',{paused:false});go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});}
 function wait(f){for(let i=0;f();i++){a(i<70);tick();}}
 function reach(type,d){const q=B.preview(s(),{type,...d}),r=(q.journey||q).rations;if(r>s().rations)go('buyRation',{qty:r-s().rations});go(type,d);wait(()=>s().travel);}
 return {s,b,go,tick,wait,reach,orders,frames,snap:()=>record(g),save:()=>B.exportSave(s())};
}
const units=b=>b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.ready,u.injury,u.saved]);
function score(b,c,mode){
 const u=A.unit(b,c.actor),v=A.unit(b,c.target),foes=X.standing(b,'enemy'),d=X.dist;
 if(c.type==='rescue')return 2600;
 if(mode==='parcel'){
  const ps=b.parcels.filter(x=>!x.delivered),gate=X.mission(b).gates.player,own=ps.find(x=>x.carrier===u?.id);
  if(c.type==='retreat')return b.progress.done?2050:-1100;
  if(c.type==='deliver')return 1900;if(c.type==='pickup')return 1700;
  if(c.type==='handoff'&&own&&d(v.at,gate)<d(u.at,gate))return 1630;
  if(c.to&&own&&d(c.to,gate)<d(u.at,gate))return 1500-20*d(c.to,gate);
  if(c.type==='attack')return 940-v.hp;
  if(c.to&&ps.some(x=>x.at&&!x.carrier)){
   const visible=ps.filter(x=>x.at&&!x.carrier),from=Math.min(...visible.map(x=>d(u.at,x.at))),to=Math.min(...visible.map(x=>d(c.to,x.at)));
   if(to<from)return 1150-25*to;
  }
  return c.type==='guard'?500:0;
 }
 if(c.type==='attack')return 1450-v.hp;
 if(c.to&&foes.length)return 650-Math.min(...foes.map(v=>d(c.to,v.at)))*32+(foes.some(v=>X.reach(u,c.to,v.at))?200:0);
 return c.type==='guard'?350:-900;
}
function play(z,mode,intervene=false){
 let decision=null;
 for(let i=0;z.b();i++){
  a(i<180);const b=z.b();if(b.side==='enemy'){z.go(A.choose(b));continue;}
  const legal=A.legal(b),best=legal.map((c,i)=>[c,score(b,c,mode),i]).sort((x,y)=>y[1]-x[1]||x[2]-y[2])[0][0];
  if(intervene!==false&&b.round===2&&b.step===12){
    const c=legal.find(c=>c.type==='guard'&&c.actor==='lena');
    const away=legal.find(c=>c.type==='disengage'&&c.actor==='lena'&&c.to==='B4');
    const baddy=A.unit(b,'foe:0');
    decision={r:b.round,k:b.step,units:units(b),baddy:baddy&&[baddy.at,baddy.ready,baddy.equipment],legal:legal.filter(c=>c.actor==='lena'),hold:c&&R.line(b,c),attack:best.type==='attack'&&R.attackLine(b,best),away:away&&R.line(b,away)};
    z.go(intervene==='guard'?(c??best):intervene==='away'?(away??best):best);
  }else z.go(best);
 }
 return decision;
}
function initial(seed,who){
 const z=engine(F.open(B.create({name:'Pod innym dachem',seed,stewardship:true})));
 z.go({type:'hire',id:who});z.go({type:'moveHome',to:'ford',pause:true});z.reach('accept',{offerId:'first-ford'});z.wait(()=>z.s().home.travel);
 a.equal(z.s().hour,12);const before=z.snap();a.equal(z.s().home.place,'ford');z.go('begin');play(z,'raid');
 const after=z.snap(),rescues=z.frames.filter(x=>x.c.type==='rescue'&&!x.c.actor.startsWith('foe:'));
 const quiet=z.snap();
 z.go('closeReport');return {z,before,after,closed:z.save(),quiet,rescues};
}
const cases=[[36,'ira'],[40,'ira'],[40,'dobek']];
if(process.argv[3]==='first')for(const [seed,who] of cases){
 try{const x=initial(seed,who);console.log(JSON.stringify({seed,who,before:x.before,after:x.after,rescues:x.rescues,save:x.closed,orders:x.z.orders}));}
 catch(e){console.log(JSON.stringify({seed,who,error:e.code??String(e),stack:String(e.stack)}));}
}
function route(seed,who,mode,opening){
 const x=initial(seed,who),{z}=x,{go,reach,wait,s,b}=z,medic=seed===36?'ira':'miran';
 const before=z.snap();
 if(mode==='poczekaj'){go('swapHome',{stay:'lena'});const h=s().hour+8;wait(()=>s().hour<h);go('fieldJoin',{id:'lena'});reach('accept',{offerId:'first-recover'});
 }else if(mode==='zastepczyni'){
  go('hire',{id:'runa'});go('swapHome',{stay:'lena'});reach('accept',{offerId:'first-recover'});
 }else{
  go('swapHome',{stay:'lena'});go('swapHome',{stay:medic});go('houseRefuel');
  go('moveHome',{to:'mill',pause:true});reach('travel',{to:'mill'});
  wait(()=>s().home.travel);go('fieldJoin',{id:'lena'});go('fieldJoin',{id:medic});

  if(mode==='szyk'){
   const lead=who==='dobek'?'dobek':seed===36?'ira':'miran';
   go('place',{id:lead,slot:s().roster.lena.startSlot});
  }
  reach('accept',{offerId:'first-recover'});
 }
 const pre=z.snap(),save=z.save(),can=B.preview(z.s()).offers.find(x=>x.id==='first-recover');
 go('begin');const seedField=s().pending.battleSeed,beforeFight=units(b()),first={state:units(b()),legal:A.legal(b())};
 if(opening){for(const c of opening){go(c);while(b()?.side==='enemy')go(A.choose(b()));}}
 const moment=play(z,'parcel',seed===36?(mode==='oslona'?'guard':mode==='odsun'?'away':mode==='kurs'?'inspect':false):false);return {seed,who,mode,opening,before,pre,save,can,seedField,beforeFight,first,moment,after:z.snap(),orders:z.orders,frames:z.frames,final:z.save()};
}
if(process.argv[3]!=='first')for(const [seed,who] of cases)for(const mode of ['kurs','szyk','zastepczyni','poczekaj']){
 try{console.log(JSON.stringify(route(seed,who,mode,null)));}
 catch(e){console.log(JSON.stringify({seed,who,mode,error:e.code??String(e),stack:String(e.stack)}));}
}

if(process.argv[3]!=='first')for(const mode of ['oslona','odsun']){
 try{console.log(JSON.stringify(route(36,'ira',mode,null)));}catch(e){console.log(JSON.stringify({mode,error:e.code??String(e),stack:String(e.stack)}));}
}
