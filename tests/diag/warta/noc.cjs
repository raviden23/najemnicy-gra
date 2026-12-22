'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs'),R=require(root+'/battle/reply.cjs');
const raw=n=>fs.readFileSync(p.join(__dirname,'../przystan',n+'.json'),'utf8');
const input='Olin-odbior-both-powrot';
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
function play(z,kind){
 z.go('begin');
 for(let i=0;z.b();i++){
  a(i<180);const b=z.b();if(b.side==='enemy'){z.go(A.choose(b));continue;}
  const own=X.standing(b,'player'),par=b.parcels?.filter(v=>!v.delivered)||[],gate=X.mission(b).gates?.player;
  const score=o=>{
   const u=A.unit(b,o.actor),t=A.unit(b,o.target),carry=par.find(x=>x.carrier===u?.id);
   if(o.type==='rescue')return 2800;
   if(o.type==='retreat')return b.progress.done&&own.some(v=>v.hp<=3)&&b.round>=2?2050:-1100;
   if(kind==='toll'){
    const sites=['D2','D6'];
    if(o.to&&sites.includes(o.to))return 1450+(o.to==='D2'?2:1);
    if(o.type==='guard'&&sites.includes(u.at))return 1390;
    if(o.type==='attack')return sites.includes(t.at)?1350:700;
    if(o.to){const free=sites.filter(at=>!own.some(v=>v.at===at));if(free.length){const d=Math.min(...free.map(x=>X.dist(o.to,x))),f=Math.min(...free.map(x=>X.dist(u.at,x)));if(d<f)return 810-30*d;}}
   }else{
    if(o.type==='deliver')return 1900;
    if(o.type==='pickup')return 1700;
    if(o.type==='handoff'&&carry&&X.dist(t.at,gate)<X.dist(u.at,gate))return 1630;
    if(o.to&&carry&&X.dist(o.to,gate)<X.dist(u.at,gate))return 1500-20*X.dist(o.to,gate);
    if(o.type==='attack')return 940-t.hp;
    if(o.to&&par.some(x=>x.at&&!x.carrier)){const v=par.filter(x=>x.at&&!x.carrier),f=Math.min(...v.map(x=>X.dist(u.at,x.at))),d=Math.min(...v.map(x=>X.dist(o.to,x.at)));return d<f?1150-d*25:0;}
   }
   return o.type==='guard'?480:0;
  };
  z.go(A.legal(b).map((o,i)=>[o,score(o),i]).sort((u,v)=>v[1]-u[1]||u[2]-v[2])[0][0]);
 }
}
function actualStart(){const z=engine(F.recover(raw('Olin-odbior-pre')));for(const c of JSON.parse(raw('Olin-odbior-both-rozkazy')))z.go(c);return {save:z.save(),orders:z.orders,frames:z.frames,state:z.snap()};}
function start(mode,full){
 const z=engine(F.recover(full?actualStart().save:raw(input))),{go,reach,wait,s}=z;
 const first=z.snap();
 go('houseRefuel');
 go('swapHome',{stay:'ira'});
 if(mode!=='olin-pole')go('swapHome',{stay:'olin'});
 go('hire',{id:'runa'});if(mode!=='olin-pole')go('hire',{id:'wika'});
 go('buyRation',{qty:mode==='olin-pole'?1:2});
 go('moveHome',{to:'ford',pause:true});const departure=z.snap();
 reach('accept',{offerId:'late-toll'});const pre=z.snap();play(z,'toll');const toll=z.snap();
 go('closeReport');reach('travel',{to:'ford'});wait(()=>s().home.travel);const meet=z.snap();
 return {z,first,departure,pre,toll,meet};
}
function arm(z,mode){
 const {go,s}=z;
 function replace(join,stay){if(s().home.crew.includes(join))go('swapHome',{stay,join});}
 replace('lena','miran');replace('ira','runa');if(mode!=='mieszana')replace('olin','wika');
 if(mode==='szyk')go('place',{id:'ira',slot:s().roster.lena.startSlot});
 if(mode==='pancerz')go('repair',{id:'lena'});
}
const hit=(b,c)=>({type:c.type,actor:c.actor,target:c.target,to:c.to,line:R.line(b,c),attack:c.type==='attack'?R.attackLine(b,c):null});
function battle(z,mode){
 const {b,go}=z;go('begin');const seed=z.s().pending.battleSeed,opening=units(b());let choice=null;
 for(let i=0;b();i++){
  a(i<180);const g=b();if(g.side==='enemy'){go(A.choose(g));continue;}
  const legal=A.legal(g),foes=X.standing(g,'enemy'),d=X.dist;
  function val(c){
   if(c.type==='retreat')return -1000;
   if(c.type==='rescue')return 2000;
   if(c.type==='attack')return 1000-A.unit(g,c.target).hp;
   if(c.to&&foes.length)return 650-Math.min(...foes.map(v=>d(c.to,v.at)))*32+(foes.some(v=>X.reach(A.unit(g,c.actor),c.to,v.at))?200:0);
   return c.type==='guard'?350:-900;
  }
  let best=legal.map(c=>[c,val(c)]).sort((a,b)=>b[1]-a[1])[0][0];
  if(!choice&&g.round===1&&X.standing(g,'player').some(u=>u.id==='lena')){
   const guard=legal.find(c=>c.type==='guard'&&c.actor==='lena'),act=legal.find(c=>c.type==='attack'&&c.actor==='lena'),openingMove=legal.find(c=>c.type==='move'&&c.actor==='lena'&&c.to==='D5');
   const there=openingMove&&R.line(g,openingMove);
   if(openingMove&&there){
    const pinned=legal.filter(c=>c.type==='move'&&c.actor==='lena').map(c=>hit(g,c));
    choice={r:g.round,k:g.step,units:units(g),best,openingMove,there,guard:guard&&hit(g,guard),attack:act&&hit(g,act),pinned};
    if(mode==='dylemat')best=A.unit(g,'lena').hp>=8?openingMove:legal.find(c=>c.type==='move'&&c.actor==='lena'&&c.to==='C5')??guard??best;
    if(mode==='zostan')best=guard??best;
    if(mode==='D5'||mode==='C5')best=legal.find(c=>c.type==='move'&&c.actor==='lena'&&c.to===mode)??best;
   }
  }
  go(best);
 }
 return {seed,opening,choice};
}
function take(mode,full,form,style){
 const {z,first,departure,pre,toll,meet}=start(mode,full);
 a.equal(meet.h,41);if(mode!=='olin-pole')a.equal(meet.m,22);
 arm(z,form);const chosen=z.snap();
 z.reach('accept',{offerId:'second-ford'});const nightPre=z.snap(),nightSave=z.save();
 const fight=battle(z,style);return {mode,full,form,style,first,departure,pre,toll,meet,chosen,nightPre,nightSave,fight,last:z.snap(),orders:z.orders,frames:z.frames,save:z.save()};
}
if(require.main===module){
 console.log(JSON.stringify({actual:actualStart()}));
 for(const [mode,full,form,style] of [
  ['standard',false,'trzej','dylemat'],['standard',true,'trzej','dylemat'],['standard',true,'mieszana','dylemat'],
  ['standard',true,'trzej','zostan'],['standard',true,'szyk','dylemat'],['standard',true,'pancerz','dylemat'],
  ['standard',true,'pancerz','D5'],['standard',true,'pancerz','C5'],
  ['olin-pole',true,'trzej','dylemat']]){
  try{console.log(JSON.stringify(take(mode,full,form,style)));}
  catch(e){console.log(JSON.stringify({mode,full,form,style,error:e.code??String(e),stack:String(e.stack)}));}
 }
}
