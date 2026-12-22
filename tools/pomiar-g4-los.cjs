'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {dirname,resolve}=require('node:path');
const {loadG4}=require('./przeprawa-runtime.cjs');
const {engine,start,play,forkBattle}=require('./gracz-szukajacy.cjs');
const {delta}=require('./pomiar-g4-zagrozenie.cjs');
const worlds=require('./pomiar-g4-ziarna.json');

// Frozen before opening the test outcomes. Both plans get the same dice
// number in a pair; their later rolls may differ because they issue other orders.
const R=4;
const publishedDice=0x35b41052;
const testStarts=()=>worlds.testowe.flatMap(seed=>Object.entries(worlds.sklady)
  .map(([crew,order])=>({seed,crew,order})));
const methods=['szukający','P4'];
const actorSides=['player','enemy'];
const choices=['full','graze','miss'];

function draws(e,seed,crew,n=R){
  const all=new Set();
  for(let i=0;i<n;i++){
    for(let j=0;j<=100;j++){
      const value=e.rng.derive(publishedDice,['LOS',seed,crew,i,j].join('/'));
      if(!all.has(value)){all.add(value);break;}
    }
  }
  assert.equal(all.size,n,'Brakuje różnych ziaren na ten sam start.');
  return [...all];
}
function chartFor(before,after,cmd,A){
  const attacks=delta(before,after).filter(event=>event.type==='attack');
  if(cmd.type==='attack')assert(
    attacks.some(event=>event.actor===cmd.actor&&event.target===cmd.target),
    'Brak natywnego zdarzenia ciosu po legalnym rozkazie.');
  // A change to the rules may strike in a reaction to another order.
  // Count actual native events, not just which button was pressed.
  return attacks.map(event=>{
    const side=(A.unit(before,event.actor)??A.unit(after,event.actor))?.side;
    assert(actorSides.includes(side)&&choices.includes(event.hit));
    assert(Number.isInteger(event.odds?.bonus)&&typeof event.odds?.eligible==='boolean',
      'Brak bonusu/progu ochrony w natywnym zdarzeniu ciosu. Nie można dopowiadać szans.');
    assert(event.odds.eligible||event.odds.bonus===0);
    return {side,actor:event.actor,hit:event.hit,bonus:event.odds.bonus,eligible:event.odds.eligible,
      target:event.target,round:event.round};
  });
}

const newTally=()=>({attacks:0,full:0,graze:0,miss:0,withBonus:0,series:0,unprotected:0,longest:0});
function series(attacks) {
  const result=Object.fromEntries(actorSides.map(s=>[s,newTally()])), perActor=new Map();
  const excursions=[];
  function flush(key,stats){
    if(!stats.pending.length)return;
    const tally=result[stats.side], length=stats.pending.length;
    tally.longest=Math.max(tally.longest,length);
    if(length>=3){
      const unprotected=stats.pending.some(x=>!x.eligible);
      tally.series++;
      if(unprotected)tally.unprotected++;
      excursions.push({key,length,unprotected,events:[...stats.pending]});
    }
    stats.pending.length=0;
  }
  for(const item of attacks){
    const key=item.side+'/'+item.actor, data=perActor.get(key)??{side:item.side,pending:[]};
    perActor.set(key,data);
    const v=result[item.side];
    v.attacks++;v[item.hit]++;
    if(item.bonus>0)v.withBonus++;
    if(item.hit==='miss')data.pending.push(item);
    else flush(key,data);
  }
  for(const [key,data] of perActor)flush(key,data);
  return {result,excursions};
}

function classify(wins) {
  assert(wins.length>=2&&wins.every(v=>typeof v==='boolean'));
  return wins.every(Boolean)?'win':wins.every(w=>!w)?'loss':'varied';
}
function combine(target,rows) {
  for(const side of actorSides)for(const [key,count] of Object.entries(rows[side])){
    target[side][key]=key==='longest'?Math.max(target[side][key],count):target[side][key]+count;
  }
}
function measure(load,{starts=testStarts(),players=methods}={}) {
  const e=engine(load), classTotals=Object.fromEntries(players.map(p=>[p,{win:0,loss:0,varied:0}]));
  const seriesTotals=Object.fromEntries(actorSides.map(k=>[k,newTally()])),rows=[];
  for(const world of starts){
    const g=start(load,e,world.seed,world.order), caseDice=draws(e,world.seed,world.crew);
    // The seed swap cannot be a reload of the contract with a new world seed.
    const {seed:realSeed,...visibleStart}=g.battle;
    assert(!caseDice.includes(realSeed),'Jedno z losowań pokryło się z prawdziwym stanem RNG; odmawiam porównania.');
    for(const roll of caseDice){
      const {seed:dice,...sameStart}=forkBattle(g.battle,roll);
      assert.equal(dice,roll);
      assert.deepEqual(sameStart,visibleStart,'Podmiana RNG zmieniła układ startu.');
    }
    for(const player of players){
      const played=[];
      for(const roll of caseDice){
        const attacks=[];
        const result=play(e,g,world.order,{player,rolls:roll,onCommand:(a,b,c)=>{
          attacks.push(...chartFor(a,b,c,e.A));
        }});
        const sets=series(attacks);
        combine(seriesTotals,sets.result);
        played.push({roll,win:result.win,groups:result.groups,attacks,series:sets.excursions});
      }
      const kind=classify(played.map(x=>x.win));
      classTotals[player][kind]++;
      rows.push({seed:world.seed,crew:world.crew,player,played,kind});
    }
  }
  return {starts:starts.length,rounds:R,rows,classTotals,seriesTotals};
}
function lines(result){
  const one=({win,loss,varied})=>'wygrana '+win+', porażka '+loss+', zależy od rzutu '+varied;
  const s=({attacks,series,unprotected,longest})=>'ataków '+attacks+', serii 3+ pudeł '+series+
    ', w tym '+unprotected+' z co najmniej jednym atakiem bez ochrony, najdłuższa seria '+longest;
  return ['LOS: '+Object.entries(result.classTotals).map(([p,r])=>p+' '+one(r)).join('; ')+
    ' (startów '+result.starts+', rozegrań na start '+result.rounds+')',
    'SERIE: '+s(result.seriesTotals.player)+' (ludzie); '+s(result.seriesTotals.enemy)+' (wrogowie)'];
}
function report(result,ms){
  const headers=['# Los i serie G4','',...lines(result),'',
    '„Wygrana” oznacza wszystkie trzy grupy i brak poległych. „Porażka” znaczy brak pełnej bez poległych, także po wyniku częściowym.',
    'To częstość zmian wyniku dla dwóch ustalonych polityk i czterech prób na start, nie rozkład wszystkich możliwych rzutów.',
    'Klasy szukającego liczy ta sama polityka co w SUFIT, z tą samą wiedzą o składzie rezerwy przed wejściem i tym samym modelem odpowiedzi wrogów (A.choose).',
    'Liczymy kolejne wyniki ataków tej samej osoby w jednej bitwie; trafienie i muśnięcie kończą serię. Inny atakujący nie resetuje jej.',
    'Bez ochrony oznacza natywne odds.eligible=false (nie bonus=0); zliczamy bonus także osobno. Natywne zdarzenie: warianty/g4/nadpisania/battle/core.cjs:251–270 i 320–324, próg: battle/impact.cjs:6–11.',
    'Czas: '+(ms/1000).toFixed(2)+' s. W sumie '+result.starts*result.rounds*Object.keys(result.classTotals).length+' rzeczywistych przebiegów.',
    '', '| Strona | Pełne | Muśnięcia | Pudła | Ataki z dodatnim bonusem |',
    '|---|---:|---:|---:|---:|',...actorSides.map(k=>{const b=result.seriesTotals[k];return '| '+[k==='player'?'ludzie':'wrogowie',b.full,b.graze,b.miss,b.withBonus].join(' | ')+' |';}),
    '', '| Ziarno, skład | Plan | Klasa | Wygrane / '+R+' |','|---|---|---|---:|'];
  for(const x of result.rows)headers.push('| '+[x.seed+', '+x.crew,x.player,
    ({win:'zawsze wygrana',loss:'zawsze porażka',varied:'zależy od rzutu'})[x.kind],x.played.filter(r=>r.win).length].join(' | ')+' |');
  return headers.join('\n')+'\n';
}
function run(argv){
  assert(!argv.length,'Użycie: npm run pomiar:los');
  const time=performance.now();
  const result=measure(loadG4()), outfile=resolve('wyniki-kontroli/los.md');
  fs.mkdirSync(dirname(outfile),{recursive:true});
  fs.writeFileSync(outfile,report(result,performance.now()-time));
  fs.writeFileSync(resolve('wyniki-kontroli/los.json'),JSON.stringify(result,null,2)+'\n');
  for(const line of lines(result))console.log(line);
}
if(require.main===module){try{run(process.argv.slice(2));}catch(e){console.error('Błąd miary losu: '+e.message);process.exitCode=1;}}
module.exports={R,draws,chartFor,series,classify,measure,lines,report};
