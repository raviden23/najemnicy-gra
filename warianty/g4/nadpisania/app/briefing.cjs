'use strict';
const field=require('../battle/field.cjs');
const rules=require('../battle/data/rules.json');
const B=require('../campaign/core.cjs');
const ford=require('../battle/ford-screen.cjs');
const pl=require('./pl.json'),words=pl.missionGuide;
const fill=(key,values)=>words[key].replace(/\{(\w+)\}/g,(_,k)=>String(values[k]));
function sections(g,crew,retreatLines){
 const [move,trace,weight,odds,retreat]=pl.battleHelp;
 const fatigue=[words.owe,fill('penalty',{s:rules.body.stressStep,f:rules.body.exhaustionLoss})];
 const b=g?.battle;
 if(b?.convoy?.moving){
   const goal=ford.goal(b);
   return [[ford.say('title'),b.hands?ford.opening()[0]:ford.opening().join(' ')],
    [goal.current,goal.progress+'. '+goal.clock],
    b.hands?['Jak przeprowadzić rodzinę?','Wybierz przewodnika przy następnym kroku i rozkaz prowadzenia. To wyklucza cios i osłonę. Termin jest przy rozkazie: koniec tej rundy, a jeśli rabuś dosięga przewodnika już teraz — koniec następnej. Przewodnik jest zajęty do tej chwili; cios przerywa prowadzenie, a krok musi pozostać wolny. Inny wojak może go osłonić.']:['Jak osłonić rodziny?',ford.say('guardHelp')],['Jak poruszyć się po polu bitwy?',ford.say('helpMove')],
    ['Jak wrócić po śladzie?',ford.say('returnHelp')],['Co zmienia szanse trafienia?',ford.say('helpOdds')+' '+ford.say('bodyHelp')],
    ['Kiedy ratować leżącego?',ford.say('rescueHelp')],['Co robi odwrót?',ford.say('withdrawHelp')]];
 }
 if(!b)return [[words.head,words.basics],move,odds,fatigue,trace,weight,retreat,...(crew&&!g?.campaign?.completed?.some(e=>e.offerId==='first-ford')?pl.firstFordHelp:crew?pl.convoyHelp:pl.classicHelp)];
 const mission=field.mission(b),job=B.preview(g.campaign,{type:'report',id:b.offerId});
 const heading=fill('stage',{name:job.name,done:b.progress.done,total:b.progress.total,r:b.round,limit:mission.limit});
 const relief=b.missionId==='relief',hours=rounds=>B.hoursForBattle(rounds,relief);
 const clock=g.campaign.hour;
 const end=[words.deadline,[words.rate,relief?fill('min',{n:hours(1)}):'',fill('now',{now:clock+hours(b.round),max:clock+hours(mission.limit)})].filter(Boolean).join(' ')];
 const withdraw=[words.decision,[...(b.side==='player'?retreatLines(g).map(t=>/[.!?]$/.test(t)?t:t+'.'):[words.safe]),words.down].join(' ')];
 let goal,extra=[];
 if(b.missionId==='recover'){
   goal=fill('recover',{out:mission.gates.player,back:mission.gates.enemy});
   if(b.offerId==='first-recover')extra.push(require('../campaign/quay.json').battle);
   if(b.houseTrace)extra.push([words.wheel,words.wheelInfo]);
   extra.push([words.recover2,words.recover3]);
 }else if(b.missionId==='toll'){
   goal=fill('toll',{posts:mission.targets.join(' + '),checks:mission.checkpoints.join(', ')});
 }else if(relief){
   goal=fill('relief',{post:mission.objective,checks:mission.checkpoints.join(' lub ')});
 }else{
   const passages=b.convoy?.moving?pl.firstFordHelp:b.convoy?pl.convoyHelp:pl.classicHelp;
   goal=passages[0][0]+'. '+passages[0][1];extra=passages.slice(1);
 }
 return [[heading,goal],withdraw,fatigue,end,...extra,move,odds,trace,weight];
}

// This is a short-lived explanation, not a new campaign fact. Only narrate
// an action that was actually resolved, including an enemy turn after a rescue.
// Older/reloaded reports retain their durable progress and time, not guessed moves.
function lastAction(b){
 if(ford.raiderFord(b)){
   // Attach only through the existing transient receipt, not the campaign/saves.
   const hits=ford.visibleHits(b).map(e=>ford.hitDetails(b,e).line);
   return hits.length?{id:b.battleId,text:hits.join(' ')}:null;
 }
 if(!b.parcels.length||b.outcome==='retreat'&&!b.houseTrace)return null;
 const tail=b.feed.at(-1);
 const lines=[];
 if(b.houseTrace){
   const who=b.history.find(c=>c.trace==='trace:house');
   lines.push(who?fill('wheelClaim',{name:b.units.find(u=>u.id===who.actor).name,at:who.to}):words.wheelEmpty);
 }
 if(b.outcome==='retreat')return {id:b.battleId,text:lines.join(' ')};
 if(tail?.type==='deliver'){
  const from=b.units.find(u=>u.id===tail.actor),parcel=b.parcels.find(p=>p.id===tail.parcel);
  const rescued=b.feed.slice(-3).find(x=>x.type==='rescue'&&x.round===b.round&&b.units.some(u=>u.id===x.target&&u.side==='player'&&u.saved));
  if(rescued)lines.push(fill('rescuer',{who:b.units.find(u=>u.id===rescued.target).name}));
  lines.push(fill(from.side==='enemy'?'foe':'own',{who:from.name,at:from.at,what:parcel.name}));
  if(b.parcels.every(p=>p.delivered))lines.push(words.both);
  else lines.push(words.timeUp);
 }else if(!field.standing(b,'player').length)lines.push(words.defeated);
 else if(!field.standing(b,'enemy').length)lines.push(words.remained);
 else if(b.round===field.mission(b).limit)lines.push(words.timeUp);
 return lines.length?{id:b.battleId,text:lines.join(' ')}:null;
}
function line(g,entry){
 if(entry.offerId==='first-ford'&&entry.convoyReason)return g?.receipt?.id===entry.battleId?g.receipt.text:'';
 const n=B.hoursForBattle(entry.rounds,!!entry.relief);
 const turns=fill('after',{r:entry.rounds,n,start:entry.hour-n,end:entry.hour});
 return [g?.receipt?.id===entry.battleId?g.receipt.text:null,turns].filter(Boolean).join(' ');
}
module.exports={sections,lastAction,line};
