'use strict';
// A translation of public state only: never issues an order, reads a seed or sets a result.
const field=require('./field.cjs'),convoy=require('./convoy.cjs'),A=require('./core.cjs');
const {g4Screen:copy,g4Names}=require('../app/pl.json');
const say=(key,values={})=>copy[key].replace(/\{(\w+)\}/g,(_,k)=>String(values[k]??''));
const accusative=name=>g4Names[name]||'postać „'+name+'”';
function fieldCount(range,min=range){
 const n=range%100,unit=range===1&&min===1?'pole':range%10>=2&&range%10<=4&&!(n>=12&&n<=14)?'pola':'pól';
 return (min===range?String(range):min+'–'+range)+' '+unit;
}
function points(x){return fieldCount(x).replace(/pól$/,'punktów').replace(/pola$/,'punkty').replace(/pole$/,'punkt');}
function targetReason(escorts=[],wounded=false){
 return escorts.length?say(wounded?'reasonBoth':'reasonEscort',{groups:escorts.join(', ')}):wounded?say('reasonWound'):'';
}
function attackSentence({actor,target,hit,hp=0,armor=0,escorts=[],wounded=false,guiding=false}){
 const why=guiding&&escorts.length?'bo prowadzi rodzinę nr '+escorts.join(', ')+(wounded?' i jest ranny':''):targetReason(escorts,wounded);
 const intro=say(({full:'attackFull',graze:'attackGraze',miss:'attackMiss'})[hit],{actor,target:accusative(target)});
 const counted={hp:points(hp),armor:points(armor)};
 const damage=hp&&armor?say('attackBoth',counted):hp?say('attackHp',counted):armor?say('attackArmor',counted):'';
 return [intro,damage,why?say('attackReason',{actor,why}):''].filter(Boolean).join(' ');
}
function raiderFord(b){return b?.offerId==='first-ford'&&b.enemyId==='raiders'&&convoy.moving(b);}
const activationEnd=new Set(['disengage','guard','attack','rescue','relieve','lead','coverAlly','pickup','deliver','handoff','relay']);
function visibleHits(b){
 if(!raiderFord(b)||b.outcome==='retreat')return [];
 // Moving and returning do not end an activation. Family events and round changes do not consume the mark.
 const after=b.feed.findLastIndex(e=>activationEnd.has(e.type)&&A.unit(b,e.actor)?.side==='player');
 return b.feed.slice(after+1).filter(e=>e.type==='attack'&&
   A.unit(b,e.actor)?.side==='enemy'&&A.unit(b,e.target)?.side==='player');
}
function hitDetails(b,e){
 const actor=A.unit(b,e.actor).name,target=A.unit(b,e.target).name;
 const {hp,armor,down,wound}=e.effect, freshWound=!!(wound&&hp&&!down&&!e.ford?.targetWound);
 const phrase=[attackSentence({actor,target,hit:e.hit,hp,armor,
    escorts:e.ford?.targetEscort,wounded:e.ford?.targetWound,guiding:e.ford?.targetGuide}),
   down?say('eventDown',{target}):freshWound?say('freshWound',{target:accusative(target)}):''].filter(Boolean).join(' ');
 const damage=[hp?say('compactHp',{hp}):'',armor?say('compactArmor',{armor}):'',down?say('compactDown'):freshWound?say('compactWound'):''].filter(Boolean).join(' · ');
 return {phrase,line:say('hitRound',{r:e.round})+' '+phrase,heading:say('compactHit',{r:e.round,actor,target}),
   effect:e.hit==='miss'?say('compactMiss'):damage||say('compactNoLoss')};
}
function knockdownThreats(b){
 const result=new Map();
 if(!raiderFord(b)||b.outcome)return result;
 // This is a conditional, legal blow from the current enemy hex. No seed, AI choice or simulated moves.
 const board=Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
 const reply=b.side==='enemy'?board:{...board,side:'enemy',active:null,fordWithdrawal:false};
 for(const c of A.legal(reply)){
   if(c.type!=='attack')continue;
   const {odds,effects}=A.preview(reply,c);
   if(odds.full<=0||!effects.full.down||result.has(c.target))continue;
   result.set(c.target,say('possibleDown',{actor:A.unit(reply,c.actor).name,target:accusative(A.unit(reply,c.target).name)}));
 }
 return result;
}
function roundWord(left){
 return left===1?'runda':left%10>=2&&left%10<=4&&!(left%100>=12&&left%100<=14)?'rundy':'rund';
}
function goal(b){
 const {limit}=field.mission(b),{done,total}=b.progress;
 const left=Math.max(0,limit-b.round+1),values={done,total,limit,left,round:b.round,roundWord:roundWord(left)};
 return {headline:say('header',values),progress:say('progress',values),clock:say('clock',values),current:say('current',values),...values};
}
const opening=()=>['opening','openingGuard','openingFoes'].map(key=>say(key));
const quiet=b=>!b.outcome&&convoy.moving(b)&&b.progress.done<b.progress.total&&!field.standing(b,'enemy').length&&!convoy.reserve(b);
function closeText(r){
 const {kind,remaining=[],guiding=false}=r.convoyReason;
 const {done,total}=r.progress;
 const intro=kind==='completed'?'win':kind==='withdraw'?'withdraw':kind==='noEscort'?(done?'noEscortPartial':'noEscortLoss'):(done?'partialDusk':'lossDusk');
 const advice=kind==='completed'?'winAdvice':kind==='withdraw'?'withdrawAdvice':kind==='noEscort'?'noEscortAdvice':'duskAdvice';
 const details=remaining.map(row=>{
   const note=kind==='withdraw'?'endWithdraw':({escort:'endEscort',enemy:'endEnemy',time:'endTime',water:'endWater',way:'endWay'})[row.reason]||'endOther';
   return say('endAt',row)+' '+say(note,{...row,foe:row.foe||say('foeDefault')});
 });
 if(guiding){
   const cause=kind==='dusk'?'Zapadł zmrok, zanim wszystkie rodziny dotarły na drugi brzeg: '+done+' z '+total+'.':say(intro,{done,total});
   return {intro:cause,advice:kind==='completed'?'Wszystkie rodziny są już bezpieczne.':
      kind==='dusk'?'Po walce gra rozlicza tylko czas, który pozostał do zmroku.':'',details:remaining.map((row,i)=>row.reason==='escort'?say('endAt',row)+' Brak skutecznego prowadzenia.':details[i])};
 }
 return {intro:say(intro,{done,total}),advice:say(advice),details};
}
module.exports={goal,opening,quiet,closeText,say,accusative,fieldCount,points,targetReason,attackSentence,raiderFord,visibleHits,hitDetails,knockdownThreats};
