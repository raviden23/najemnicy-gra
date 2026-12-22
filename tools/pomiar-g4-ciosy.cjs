'use strict';

const assert = require('node:assert/strict');
const {createSession} = require('./cli.cjs');
const {trace} = require('./pomiar-g4-zagrozenie.cjs');
const {onScreen} = require('./pomiar-g4-ciosy-ekran.cjs');
const seeds = require('./pomiar-g4-ziarna.json');

const clean = s => String(s).normalize('NFC').replace(/\s+/gu,' ').trim();
const format = (s, values) => s.replace(/\{(\w+)\}/g,(_,key)=>String(values[key]??''));
const nextRound = 'następna runda';
function wording(load, event) {
  const words=load('../app/pl.json').g4Battle;
  const vals={actor:event.actorName,target:event.targetName,hp:event.hp,armor:event.armor,r:event.round};
  let screen;
  try{screen=load('../battle/ford-screen.cjs');}
  catch(error){if(error.code!=='MODULE_NOT_FOUND'||!error.message.includes("Cannot find module '../battle/ford-screen.cjs'"))throw error;}
  // Include the actual effect, but don't require the added narrative about
  // why the AI chose its target to be visible for a hit to qualify.
  const plain=clean(screen?.attackSentence?screen.attackSentence(valsWithHit(vals,event)):
    format(words[event.hit==='miss'?'eventMiss':'eventHit'],vals));
  const down=event.down?clean(format(words.eventDown,vals)):'';
  const round=clean(format(words.eventRound,vals));
  return {plain,down,texts:[clean(round+' '+plain)]};
}
function valsWithHit(vals,event) {
  return {...vals,hit:event.hit,escorts:[],wounded:false};
}
function matchesText(line,event) {
  if(event.down&&!line.includes(event.down))return false;
  return event.texts.some(phrase=>line.includes(phrase))||((event.pinned||event.ending)&&line.includes(event.plain));
}
function asLines(text,event) {
  return String(text).split('\n').map(clean).filter(line=>matchesText(line,event));
}
function withoutLine(text,event) {
  return String(text).split('\n').filter(line=>!matchesText(clean(line),event)).join('\n');
}
function effect(e) {
  return e.hit==='miss'?'chybienie': e.hp+' PŻ, '+e.armor+' pancerza'+
    (e.down?', upadek':e.wound?', rana':'');
}
const pinTypes=new Set(['move','disengage','pasteMove','return','guard','attack','rescue','relieve','pickup','deliver','handoff','relay','fordReserve']);
function currentlyPinned(frame,event){
  const b=frame.g.battle;
  if(!b)return false;
  const newest=b.feed.findLast(x=>x.round>=b.round-1&&x.actor===event.actor&&pinTypes.has(x.type));
  return newest?.type==='attack'&&newest.round===event.round&&newest.target===event.target&&newest.hit===event.hit&&
    newest.effect?.hp===event.hp&&newest.effect?.armor===event.armor;
}
function firstWitness(hit,frames) {
  const frame=frames.find(f=>f.id>=hit.id&&(!f.battle||f.terminal));
  assert(frame,'Cios '+hit.id+' nie ma stanu gracza ani końca w taśmie.');
  return frame;
}
function prefer(current,candidate) {
  if(!candidate)return current;
  if(!current||candidate.witness===nextRound&&current.witness!==nextRound)return candidate;
  return current;
}
function snapshotProof(load,hits,frames,key) {
  const columns=new Map(), terminal=new Set();
  let control=null;
  const formatted=hits.map(e=>{
    const f=firstWitness(e,frames);
    let entry=columns.get(f.id);
    if(!entry){entry={key:key+'/'+f.id,game:f.g,events:[]};columns.set(f.id,entry);}
    const ready={...e,...wording(load,e),key:key+'/'+e.id,frame:f.id,
      witness:!f.battle?'koniec':f.round===e.round?'ta sama runda':nextRound,
      witnessRound:f.round,pinned:currentlyPinned(f,e),ending:!f.battle,fresh:e.id===f.id};
    const {plain,down,texts,pinned,actor,witness,ending,fresh}=ready;
    entry.events.push({key:ready.key,plain,down,texts,pinned,actor,witness,ending,fresh});
    return ready;
  });
  const browser=[...columns.values()];
  for(const item of browser){
    const text=createSession(item.game,load,true).show();
    for(const hit of item.events){
      if(!asLines(text,hit).length)continue;
      terminal.add(hit.key);
      if(!control||hit.witness===nextRound&&control.witness!==nextRound){
        control={key:hit.key,witness:hit.witness,before:1,after:Number(asLines(withoutLine(text,hit),hit).length>0)};
      }
    }
  }
  return {browser,terminal,formatted,control};
}

async function scan(load,oferta) {
  const browser=[],all=[],terminal=new Set();
  let controlTerminal=null;
  const sample=[246013,...seeds.testowe.slice(0,3)];
  for(const seed of sample)for(const plan of ['N-S','K-T']){
    const battle=trace({load,oferta},seed,seeds.sklady.K1,plan,true);
    const proof=snapshotProof(load,battle.hits,battle.frames,seed+'/'+plan);
    browser.push(...proof.browser);
    all.push(...proof.formatted.map(e=>({...e,seed,plan})));
    for(const e of proof.terminal)terminal.add(e);
    controlTerminal=prefer(controlTerminal,proof.control);
  }
  const observed=await onScreen(load,browser),screen=new Set();
  const live=new Map(browser.map(item=>[item.key,new Set(item.events.map(e=>e.key))]));
  assert.equal(live.size,browser.length);
  assert.equal(observed.frames.length,browser.length,'Brakuje renderów Chromium.');
  for(const row of observed.frames)for(const event of row.matches){
    assert(live.get(row.key)?.has(event),'Cios poza wybranym pierwszym stanem gracza.');
    screen.add(event);
  }
  for(const c of [controlTerminal,observed.control])if(c)assert.equal(c.after,0,'Mutacja próbna nie usunęła dowodu ciosu.');
  if(oferta==='first-ford')assert(
    [controlTerminal,observed.control].some(c=>c?.witness===nextRound),
    'Nie wykonano próby czułości dla świadka w następnej rundzie.'
  );
  const scored=all.map(e=>({...e,terminal:terminal.has(e.key),screen:screen.has(e.key)}));
  const line='CIOSY WIDOCZNE: tekst '+terminal.size+'/'+all.length+', ekran '+screen.size+'/'+all.length;
  const describe=c=>c?'1 → 0 dla '+c.key+' (świadek: '+c.witness+')':'brak dodatniego świadka w tej próbce';
  const markdown=['## Widoczność rzeczywistych ciosów','','**'+line+'**',
    'Próba: '+sample.join(', ')+', Lena/Miran/Ira, plany N-S i K-T; ten sam mianownik dla obu interfejsów.',
    'Każdy wiersz dotyczy wykonanego rozkazu wroga, również pudła. Odczyt tylko w pierwszym stanie, w którym gracz może znów wydać rozkaz, albo na końcu bitwy. Bez dymków, logu, najechania i kliknięcia.',
    'Próba usunięcia linii CLI: '+describe(controlTerminal)+'; próba ukrycia rzeczywistej etykiety stylem: '+describe(observed.control)+'.',
    '', '| Ziarno | Plan | Runda ciosu | Kto | Kogo | Skutek | Czego brakowało | Świadek |',
    '|---:|---|---:|---|---|---|---|---|'];
  for(const e of scored.filter(x=>!x.terminal||!x.screen)){
    const lacking=[!e.terminal&&'tekst',!e.screen&&'ekran'].filter(Boolean).join(' i ');
    markdown.push('| '+[e.seed,e.plan,e.round,e.actorName,e.targetName,effect(e),lacking,e.witness].join(' | ')+' |');
  }
  return {line,markdown,scored,controlTerminal,controlScreen:observed.control};
}

module.exports={wording,asLines,withoutLine,firstWitness,snapshotProof,scan};
