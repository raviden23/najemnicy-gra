'use strict';
const f=require('./field.cjs');
const hands=require('./busy-hands.cjs');
const camp='B4',bank=['F2','F3','F4','F5','F6'],checkpoints=[1,2,3];
const active=b=>!!b.convoy;
const moving=b=>!!b.convoy?.moving;
// Active escort is this round's guard order, not mere adjacency or a transferred defence.
const escorting=(b,u)=>moving(b)&&!hands.active(b)&&u?.side==='player'&&f.alive(u)&&u.guarding&&u.escortRound===b.round;
const escorts=(b)=>f.standing(b,'player').filter(u=>!moving(b)||escorting(b,u));
// Pusta plansza przed rzeczywistym pojawieniem się rezerwy nie wystarcza.
const safePassage=b=>moving(b)&&b.units.some(u=>u.fordReserve)&&!f.standing(b,'enemy').length;
const welcome=(modern=false)=>({families:[],last:null,...(modern?{moving:true,reserveUnit:null}:null)});
const gates=['I4','I3','I5','I2','I6','I1','I7','H4'];
const reserve=b=>moving(b)&&b.convoy.reserveUnit?{round:4,gates:[...gates]}:null;
function arrive(b){
 const pending=reserve(b);
 if(!pending||b.round<pending.round)return null;
 const at=gates.find(h=>!f.terrain(b).blocked.includes(h)&&!f.standing(b).some(u=>u.at===h));
 if(!at)return null;
 const u=b.convoy.reserveUnit;b.convoy.reserveUnit=null;
 u.at=at;u.fordReserve=true;b.units.push(u);
 return {type:'fordReserve',actor:u.id,to:at};
}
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
 const {river,distance,causes}=road(b,moving(b));
 const cut=at=>moving(b)?f.standing(b,'enemy').filter(v=>v.at===at):causes(at);
 return Object.fromEntries(f.cells.map(at=>[at,{water:river.has(at),reachesBank:distance[at]!==undefined,
  covered:escorts(b).some(v=>f.dist(v.at,at)<=1),
  cuts:cut(at).map(v=>({id:v.id,name:v.name,at:v.at,occupies:v.at===at}))}]));
}
// A witnessed route may disappear after a move. Never promote a local
// blocked neighbour to the cause of the loss of the complete route.
function lastClosure(b,at,expectedRound=null){
 if(moving(b))return null;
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
 const friendly=escorts(b);
 const cover=hex=>friendly.filter(v=>f.dist(v.at,hex)<=1);
 const local=moving(b);
 const {river,distance,obstruction}=road(b,local||cleared);
 const occupied=hex=>!cleared&&f.standing(b,'enemy').find(x=>x.at===hex);
 const reason=hex=>{
  if(river.has(hex))return {at:hex,reason:'water'};
  const foe=local?occupied(hex):obstruction(hex);
  if(!local&&foe)return {at:hex,reason:'enemy',foe:foe.id};
  if(distance[hex]===undefined||distance[hex]>=(distance[u]??Infinity))return {at:hex,reason:'way'};
  if(foe)return {at:hex,reason:'enemy',foe:foe.id};
  const escort=cleared&&local?[]:cover(hex);if(!cleared&&!escort.length)return {at:hex,reason:'escort'};
  return {at:hex,escort:escort.map(v=>v.id),distance:distance[hex]};
 };
 return f.edges[u].map(reason).sort((a,z)=>Number(!z.reason)-Number(!a.reason)||(a.distance??99)-(z.distance??99)||(z.escort?.length||0)-(a.escort?.length||0)||a.at.localeCompare(z.at));
}
function preview(b,cleared=false){
 cleared=cleared||safePassage(b);
 const families=b.convoy.families.filter(x=>!x.done);
 if(checkpoints.includes(b.round)&&families.length+b.progress.done<checkpoints.indexOf(b.round)+1)families.push({no:checkpoints.indexOf(b.round)+1,at:camp});
 return families.map(x=>({no:x.no,at:x.at,choices:hands.advanceChoices(b,x,open(b,x.at,bank[2],cleared),cleared)}));
}
function advance(b,cleared=false){
 const moves=preview(b,cleared),events=[];
 for(const plan of moves){
  const current=b.convoy.families.find(x=>x.no===plan.no)||{no:plan.no,at:camp};
  if(!b.convoy.families.includes(current))b.convoy.families.push(current);
  const next=plan.choices.find(x=>!x.reason);
  if(!next){events.push(hands.prepare(b,plan)??{type:'familyWait',...plan});continue;}
  const from=current.at;
  current.at=next.at;current.done=bank.includes(next.at);
  if(current.done)b.progress.done++;
  // Marsz bez eskorty nie ma aktora. Nie zapisuj undefined, ktore znika przy nastepnym kopiowaniu JSON.
  const actor=moving(b)&&!next.escort.length?{}:{actor:next.escort?.[0]};
  events.push({type:current.done?'familyCross':'familyStep',no:current.no,from,to:next.at,...actor,...(moving(b)?{escort:[...next.escort]}:{})});
 }
 b.convoy.last=events;
 return events;
}
// Candidate steps include those still waiting for a guard, but never a blocked/occupied one.
function localSteps(b){
 return preview(b).map(g=>({no:g.no,steps:g.choices.filter(c=>!c.reason||c.reason==='escort').map(c=>c.at)}));
}
function nearGroups(b,u,steps=localSteps(b)){
 return steps.filter(g=>g.steps.some(at=>f.dist(at,u.at)<=1)).map(x=>x.no);
}
function pressureState(b){
 const steps=localSteps(b),people=f.standing(b,'player');
 return people.map(u=>{
  const near=nearGroups(b,u,steps),covered=escorting(b,u)?near:[];
  const wounded=u.injury==='wound',important=covered.length>0||wounded;
  const weight=Number(covered.length>0)*80+Number(wounded)*55;
  return {u,near,covered,wounded,important,weight,priority:weight+(10-u.hp)*4-u.equipment.durability,
    isolated:!people.some(v=>v!==u&&f.adjacent(v.at,u.at))};
 });
}
function intent(b,u,focus=pressureState(b)){
 const direct=focus.filter(x=>f.reach(u,u.at,x.u.at));
 const prime=direct.some(x=>x.important);
 if(u.fordRole!=='pressure'&&!prime){
  const row=preview(b).flatMap(g=>g.choices.map(c=>({g,c}))).find(x=>!['water','way'].includes(x.c.reason)&&(!x.c.foe||x.c.foe===u.id));
  const plan=raidAim(b,u);
  return {kind:'crossing',at:row?.c.at??plan.at};
 }
 const value=x=>x.weight+Number(x.near.length>0)*24+Number(x.isolated)*13+(10-x.u.hp)*3-f.dist(u.at,x.u.at)*6;
 const target=(direct.length?direct.sort((x,y)=>y.priority-x.priority):[...focus].sort((x,y)=>value(y)-value(x)))[0];
 return {kind:'pressure',target:target?.u.id,at:target?.u.at,escorts:target?.covered??[],wounded:target?.wounded??false};
}
function reason(b,kind){
 const by=new Map(preview(b).map(g=>[g.no,g]));
 const remaining=b.convoy.families.filter(g=>!g.done).map(({no,at})=>{
  const row=by.get(no);
  const best=row?.choices.find(x=>!x.reason)||row?.choices.find(x=>x.reason==='escort')||row?.choices.find(x=>x.reason==='enemy');
  return {no,at,reason:best?.reason??(best?'time':'way'),...(best?{step:best.at}:{}),...(best?.foe?{foe:f.standing(b,'enemy').find(x=>x.id===best.foe)?.name??best.foe}:{})};
 });
 for(let no=1;no<=b.progress.total;no++)if(!b.convoy.families.some(g=>g.no===no))remaining.push({no,at:camp,reason:'time'});
 return {kind,round:b.round,remaining,...(hands.active(b)?{guiding:true}:{})};
}
function unreachableBeforeDusk(b){
 const {distance}=road(b,true),limit=f.mission(b).limit;
 return checkpoints.every((first,i)=>{
  const g=b.convoy.families.find(x=>x.no===i+1);
  return g?.done|| (distance[g?.at??camp]??Infinity)>limit-Math.max(b.round+1,first)+1;
 });
}
function fixedEscort(b){
 const ghost={...b,progress:{...b.progress},convoy:{...b.convoy,families:b.convoy.families.map(x=>({...x}))}};
 for(let r=b.round;r<=f.mission(b).limit;r++){
  ghost.round=r;
  advance(ghost);
  if(ghost.progress.done===ghost.progress.total)return true;
 }
 return null;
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
 if(moving(b)&&!hands.active(b))return null;
 // March forecast depends exclusively on public positions and the round, never on a roll.
 const {missionId,terrainId,offerId,enemyId,round,units}=b;
 const ghost={missionId,terrainId,offerId,enemyId,round,units,progress:{...b.progress},convoy:{...b.convoy,families:b.convoy.families.map(x=>({...x})),last:null},
   ...(b.hands?{hands:{...b.hands,guides:[],covers:[],prepared:[...b.hands.prepared]}}:{})};
 const result=progressWithoutEnemy(ghost),projected=ghost.progress.done;
 if(b.hands)for(let r=ghost.round+1;r<=result.limit+8&&ghost.progress.done<ghost.progress.total;r++){
   ghost.round=r;
   advance(ghost,true);
 }
 return {projected,limit:result.limit,remaining:result.remaining,...(b.hands?{finishRound:ghost.progress.done===ghost.progress.total?ghost.round:null}:{})};
}
function guidingText(b){
  const waits=preview(b).flatMap(g=>{
    const lead=b.hands?.guides.find(x=>x.no===g.no);
    if(lead)return ['Rodzina '+g.no+' ma ruszyć na koniec rundy '+lead.due+', o ile przewodnik jej nie zostawi, nie zostanie trafiony i krok pozostanie wolny.'];
    if(g.choices.some(c=>!c.reason))return [];
    const need=g.choices.find(c=>c.reason==='escort');
    if(need)return ['Rodzina '+g.no+' czeka na przewodnika.'];
    return g.choices.some(c=>c.reason==='enemy')?['Rodzina '+g.no+' czeka, bo rabuś zagradza przejście.']:[]; 
  });
  const result=clearProjection(b);
  const projection=reserve(b)?'Po walce: czas można policzyć po wejściu rezerwy.':
    (result.finishRound===null?'Jeśli walka skończy się teraz, nie ma wolnej drogi dla wszystkich rodzin.':
      'Jeśli walka skończy się teraz, rodziny potrzebują jeszcze '+(result.finishRound-b.round+1)+' rund (licząc bieżącą).')+
    (result.projected<b.progress.total?' Przed zmrokiem zdążą '+result.projected+' z '+b.progress.total+' rodzin.':'');
  return [...waits,projection].join(' ');
}
function duskText(result){
 if(!result.remaining.length)return 'Ostatni rozkaz w R'+result.start+'. Wszystkie rodziny dotarły na drugi brzeg przed zmrokiem.';
 return 'Ostatni rozkaz w R'+result.start+'. Po ustaniu walki '+result.remaining.map(g=>'grupa '+g.no+' ('+g.at+'): '+(g.channel==='route'?'brak dostępnej drogi na drugi brzeg':'zabrakło czasu na dojście do brzegu')).join('; ')+'. Zmrok: R'+result.limit+'.';
}
module.exports={guidingText,moving,safePassage,escorting,nearGroups,pressureState,reserve,arrive,intent,reason,fixedEscort,unreachableBeforeDusk,lastClosure,explain,active,welcome,preview,advance,bank,checkpoints,raidAim,progressWithoutEnemy,clearProjection,duskText};
