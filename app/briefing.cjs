'use strict';
const field=require('../battle/field.cjs');
const rules=require('../battle/data/rules.json');
const B=require('../campaign/core.cjs');
const pl=require('./pl.json'),words=pl.missionGuide;
const fill=(key,values)=>words[key].replace(/\{(\w+)\}/g,(_,k)=>String(values[k]));
function sections(g,crew,retreatLines){
 const [move,trace,weight,odds,retreat]=pl.battleHelp;
 const fatigue=[words.owe,fill('penalty',{s:rules.body.stressStep,f:rules.body.exhaustionLoss})];
 const b=g?.battle;
 if(!b)return [[words.head,words.basics],move,odds,fatigue,trace,weight,retreat,...(crew?pl.convoyHelp:pl.classicHelp)];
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
   const passages=b.convoy?pl.convoyHelp:pl.classicHelp;
   goal=passages[0][0]+'. '+passages[0][1];extra=passages.slice(1);
 }
 return [[heading,goal],withdraw,fatigue,end,...extra,move,odds,trace,weight];
}

// This is a short-lived explanation, not a new campaign fact. Only narrate
// an action that was actually resolved, including an enemy turn after a rescue.
// Older/reloaded reports retain their durable progress and time, not guessed moves.
function actionReceipt(b){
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
 const n=B.hoursForBattle(entry.rounds,!!entry.relief);
 const turns=fill('after',{r:entry.rounds,n,start:entry.hour-n,end:entry.hour});
 return [g?.receipt?.id===entry.battleId?g.receipt.text:null,turns].filter(Boolean).join(' ');
}
function campaignGoal(b) {
 const m=field.mission(b), total=field.total(b);
 const route=m.checkpoints?.join(', ');
 let goal;
 switch(b.missionId){
  case 'ford':
   goal=b.convoy
    ? 'Przeprowadź '+total+' rodziny na drugi brzeg do końca '+m.limit+'. rundy.'
    : 'Utrzymaj '+m.objective+' w rundach '+route+'. Za każdą odprawę przejdzie jedna rodzina.';
   break;
  case 'recover':
   goal='Oddaj '+total+' pakunki na '+m.gates.player+' do końca '+m.limit+'. rundy. Wyjście rabusiów: '+m.gates.enemy+'.';break;
  case 'toll':
   goal='Utrzymaj jednocześnie '+m.targets.join(' i ')+' do końca jednej z rund '+route+'.';break;
  case 'relief':
   goal='Utrzymaj '+m.objective+' do końca jednej z rund '+route+'.';break;
  default:return '';
 }
 return goal+(b.enemyId==='swarm'?' Rojnice to bestie, które polują na twoich ludzi, zamiast zajmować brzeg.':'');
}
function campaignProgress(b){
 const m=field.mission(b), {done,total}=b.progress;
 const parts=[
  b.missionId==='recover'?'Oddane pakunki: '+done+' z '+total+'. Rabusie wywieźli '+b.parcels.filter(x=>x.delivered==='enemy').length+'.':
  b.missionId==='toll'?'Najlepsza zakończona runda: '+done+' z '+total+' punktów. Teraz obsadzasz '+field.standing(b,'player').filter(u=>m.targets.includes(u.at)).length+' z '+total+'.':
  b.missionId==='relief'?'Stanowisko: '+(done?'utrzymane.':'jeszcze nie utrzymane.'):
  'Na brzegu: '+done+' z '+total+' rodzin.',
  'Trwa '+b.round+'. z '+m.limit+' rund.'
 ];
 const next=!b.convoy&&m.checkpoints?.find(x=>x>=b.round);
 if(next)parts.push('Najbliższa odprawa nastąpi na koniec '+next+'. rundy.');
 return parts.join(' ');
}
function campaignEnding(b){
 if(!b.outcome)return [];
 const m=field.mission(b), done=b.progress.done;
 const df=b.missionId==='ford', recover=b.missionId==='recover', toll=b.missionId==='toll';
 const result=df?'Na drugi brzeg dotarło '+done+' z '+b.progress.total+' rodzin.':recover?'Kompanii zaliczono '+done+' z '+b.progress.total+' pakunków.':toll?'Najlepsza zakończona runda: '+done+' z '+b.progress.total+' zajętych punktów.':done?'Stanowisko zostało utrzymane.':'Stanowisko nie zostało utrzymane.';
 const advice=df?(b.convoy?'Ustaw najemnika na następnym wolnym polu rodziny lub obok, zanim zapadnie zmrok.':'Postaw najemnika na '+m.objective+' przed końcem rund '+m.checkpoints.join(', ')+'.'):recover?'Zatrzymaj wrogiego nosiciela lub oddaj pakunek przy własnej bramie, zanim zabraknie czasu.':toll?'Obsadź oba punkty jednocześnie do końca tej samej rundy.':'Postaw strażnika na '+m.objective+' przed końcem jednej z wyznaczonych rund.';
 const tail=b.feed.at(-1), defeated=!field.standing(b,'player').length, enemies=!field.standing(b,'enemy').length;
 let why;
 if(b.outcome==='retreat') return ['Kompania się wycofała. '+result,'Przed odwrotem uratuj osoby, które leżą.'];
 if(defeated) return ['Kompania nie miała już żadnej stojącej osoby. '+result,'Zostaw gotowego najemnika blisko rannych, żeby mógł ich ratować.'];
 if(recover&&(tail?.type==='deliver'||enemies)&&b.parcels.every(p=>p.delivered)){
  why=tail?.type==='deliver'?'Bitwa skończyła się, gdy obie strony łącznie oddały wszystkie pakunki.':'Po pokonaniu przeciwników twoi ludzie przejęli pakunki, których rabusie nie wywieźli.';
 }else if(enemies){
  why=df?(b.convoy?'Po pokonaniu przeciwników rodziny ruszyły dalej same, ale przed zmrokiem mogły zrobić najwyżej jeden krok na rundę.':'Po pokonaniu przeciwników gra zaliczyła pozostałe odprawy, lecz nie przywróciła pominiętych.'):'Po pokonaniu wszystkich przeciwników twoi ludzie przejęli stanowisko.';
 }else if(done===b.progress.total){
  why=df?(b.convoy?'Wszystkie rodziny dotarły na drugi brzeg.':'Najemnik utrzymał punkt podczas wszystkich odpraw.'):toll?'Twoi ludzie utrzymali obie kasy na koniec tej samej rundy.':'Strażnik utrzymał stanowisko w czasie odprawy.';
 }else{
  why=df&&b.convoy?'Zapadł zmrok, zanim wszystkie rodziny dotarły na drugi brzeg.':'Minął czas na wykonanie zadania: '+m.limit+' rund.';
 }
 return [why+' '+result,advice];
}

function lastAction(b){
 const receipt=actionReceipt(b);
 // G4 keeps its own closing explanation; this is for the campaign renderer.
 if(!b.outcome||b.convoy?.moving)return receipt;
 const closing=campaignEnding(b);
 if(!closing.length)return receipt;
 return {id:b.battleId,text:[...closing,receipt?.text].filter(Boolean).join(' ')};
}
module.exports={sections,lastAction,line,campaignGoal,campaignProgress,campaignEnding};
