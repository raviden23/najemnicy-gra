'use strict';
const f=require('./field.cjs');
const camp='B4',bank=['F2','F3','F4','F5','F6'],checkpoints=[1,2,3];
const active=b=>!!b.convoy;
const welcome=()=>({families:[],last:null});
function road(b,cleared=false){
 const enemy=cleared?[]:f.standing(b,'enemy');
 const direct=new Set(enemy.filter(v=>!f.tied(b,v)).map(v=>v.id));
 const causes=hex=>enemy.filter(v=>v.at===hex||f.adjacent(v.at,hex)&&direct.has(v.id));
 const obstruction=hex=>causes(hex)[0];
 const river=new Set(f.terrain(b).blocked);
 const distance={}, queue=bank.filter(h=>!river.has(h)&&!obstruction(h));
 for(const h of queue)distance[h]=0;
 for(let i=0;i<queue.length;i++){
  for(const h of f.edges[queue[i]])if(distance[h]===undefined&&!river.has(h)&&!obstruction(h)){
   distance[h]=distance[queue[i]]+1;queue.push(h);
  }
 }
 return {river,distance,obstruction,causes};
}
function explain(b){
 const {river,distance,causes}=road(b);
 return Object.fromEntries(f.cells.map(at=>[at,{water:river.has(at),reachesBank:distance[at]!==undefined,
  covered:f.standing(b,'player').some(v=>f.dist(v.at,at)<=1),
  cuts:causes(at).map(v=>({id:v.id,name:v.name,at:v.at,occupies:v.at===at}))}]));
}
// A witnessed route may disappear after a move. Never promote a local
// blocked neighbour to the cause of the loss of the complete route.
function lastClosure(b,at,expectedRound=null){
 const topology=e=>['move','pasteMove','return','disengage','relieve','rescue'].includes(e.type)||e.type==='attack'&&e.effect?.down;
 const event=b.feed?.findLast(topology),enemy=b.units.find(u=>u.id===event?.actor&&u.side==='enemy'&&f.alive(u));
 if(!enemy||expectedRound!==null&&event.round!==expectedRound||!['move','disengage','return'].includes(event.type)||enemy.at!==event.to||!event.from||event.round<b.round-1)return null;
 const current=road(b);
 if(current.distance[at]!==undefined)return null;
 const old={...b,units:b.units.map(u=>u.id===enemy.id?{...u,at:event.from}:u)};
 const previous=road(old),first=open(old,at).find(c=>!c.reason)?.at;
 if(!first||previous.distance[at]===undefined)return null;
 let step=first;
 while(step){
  if(current.causes(step).some(x=>x.id===enemy.id)&&!previous.obstruction(step))return {at:step,name:enemy.name,from:event.from,position:enemy.at};
  step=f.edges[step].find(to=>previous.distance[to]===previous.distance[step]-1);
 }
 return null;
}
function open(b,u,goal,cleared=false){
 const friendly=f.standing(b,'player');
 const cover=hex=>friendly.filter(v=>f.dist(v.at,hex)<=1);
 const {river,distance,obstruction}=road(b,cleared);
 const reason=hex=>{
  if(river.has(hex))return {at:hex,reason:'water'};
  const foe=obstruction(hex);if(foe)return {at:hex,reason:'enemy',foe:foe.id};
  if(distance[hex]===undefined||distance[hex]>=(distance[u]??Infinity))return {at:hex,reason:'way'};
  const escort=cover(hex);if(!cleared&&!escort.length)return {at:hex,reason:'escort'};
  return {at:hex,escort:escort.map(v=>v.id),distance:distance[hex]};
 };
 return f.edges[u].map(reason).sort((a,z)=>Number(!z.reason)-Number(!a.reason)||(a.distance??99)-(z.distance??99)||(z.escort?.length||0)-(a.escort?.length||0)||a.at.localeCompare(z.at));
}
function preview(b,cleared=false){
 const families=b.convoy.families.filter(x=>!x.done);
 if(checkpoints.includes(b.round)&&families.length+b.progress.done<checkpoints.indexOf(b.round)+1)families.push({no:checkpoints.indexOf(b.round)+1,at:camp});
 return families.map(x=>({no:x.no,at:x.at,choices:open(b,x.at,bank[2],cleared)}));
}
function advance(b,cleared=false){
 const moves=preview(b,cleared),events=[];
 for(const plan of moves){
  const current=b.convoy.families.find(x=>x.no===plan.no)||{no:plan.no,at:camp};
  if(!b.convoy.families.includes(current))b.convoy.families.push(current);
  const next=plan.choices.find(x=>!x.reason);
  if(!next){events.push({type:'familyWait',...plan});continue;}
  const from=current.at;
  current.at=next.at;current.done=bank.includes(next.at);
  if(current.done)b.progress.done++;
  events.push({type:current.done?'familyCross':'familyStep',no:current.no,from,to:next.at,actor:next.escort?.[0]});
 }
 b.convoy.last=events;
 return events;
}
function raidAim(b,u){
 const visible=b.convoy.families.filter(x=>!x.done).sort((a,z)=>f.coords[z.at][0]-f.coords[a.at][0]||a.no-z.no);
 const family=visible[0]||{no:null,at:camp};
 const east=f.edges[family.at].filter(at=>f.coords[at][0]>f.coords[family.at][0]&&!f.terrain(b).blocked.includes(at));
 const occupied=f.standing(b,'enemy').filter(v=>v!==u).map(v=>v.at);
 const choices=east.filter(at=>!occupied.includes(at));
 const aims=choices.length?choices:east.length?east:[family.at];
 return {family,at:aims.sort((a,z)=>f.dist(u.at,a)-f.dist(u.at,z)||a.localeCompare(z))[0]};
}
function progressWithoutEnemy(b){
 const limit=f.mission(b).limit,start=b.round;
 const events=[];
 for(let round=start;round<=limit;round++){
  b.round=round;
  for(const result of advance(b,true))events.push({...result,round});
  if(b.progress.done===b.progress.total)break;
 }
 const remaining=b.convoy.families.filter(g=>!g.done).map(g=>({
   no:g.no,at:g.at,channel:open(b,g.at,bank[2],true).some(x=>!x.reason)?'time':'route'
 }));
 return {start,limit,remaining,events};
}
function clearProjection(b){
 const ghost={...b,progress:{...b.progress},convoy:{families:b.convoy.families.map(x=>({...x})),last:null}};
 const result=progressWithoutEnemy(ghost);
 return {projected:ghost.progress.done,limit:result.limit,remaining:result.remaining};
}
function duskText(result){
 if(!result.remaining.length)return 'Ostatni rozkaz w R'+result.start+'. Wszystkie rodziny dotarły na drugi brzeg przed zmrokiem.';
 return 'Ostatni rozkaz w R'+result.start+'. Po ustaniu walki '+result.remaining.map(g=>'grupa '+g.no+' ('+g.at+'): '+(g.channel==='route'?'brak dostępnej drogi na drugi brzeg':'zabrakło czasu na dojście do brzegu')).join('; ')+'. Zmrok: R'+result.limit+'.';
}
module.exports={lastClosure,explain,active,welcome,preview,advance,bank,checkpoints,raidAim,progressWithoutEnemy,clearProjection,duskText};
