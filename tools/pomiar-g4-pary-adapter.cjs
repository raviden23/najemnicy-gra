'use strict';

const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {startFord}=require('./przeprawa-runtime.cjs');
const {publicView}=require('./pomiar-g4.cjs');
const {plan4}=require('./pomiar-g4-decyzje.cjs');
const {forkBattle}=require('./gracz-szukajacy.cjs');
const {delta}=require('./pomiar-g4-zagrozenie.cjs');
const historical=require('../badania/g4/odtworz/B4N/naive.cjs');
const {d}=require('../badania/g4/odtworz/B4N/policy.cjs');
const {publicznyInterfejs:API}=require('./pomiar-g4-pary.protokol.json');
const arms=Object.freeze(['K-T','P4','N-S','P']);
const extended=require('./pomiar-g4-pary-polityki.cjs');
const defensive=new Set(['move','disengage','return','pasteMove']);

function engine(load){
  return {
    A:load('../battle/core.cjs'), B:load('../campaign/core.cjs'),
    C:load('../battle/convoy.cjs'), field:load('../battle/field.cjs'),
    rng:load('../shared/rules.cjs'), screen:load('../battle/ford-screen.cjs'),
    name:load('../app/pl.json').defaultName
  };
}
function setup(load,e,seed,order){
  const g=startFord(load,{name:e.name,seed,recruit:order[2],hourly:true});
  assert.deepEqual(e.field.standing(g.battle,'player').map(u=>u.id).sort(),[...order].sort());
  assert.equal(g.battle.offerId,'first-ford');
  assert.equal(g.battle.enemyId,'raiders');
  return g;
}
function sameBoard(a,b){
  const {seed:_1,...before}=a,{seed:_2,...after}=b;
  assert.deepEqual(before,after,'Podmiana samego strumienia nie może zmienić planszy/składów/rezerwy.');
}
function legacyChoice(e,b,order,arm,last){
  const state=publicView(e,b,order);
  if(arm!=='P4'&&last.round!==b.round){
    last.escort=historical.assign(state,arm,last.escort);
    last.round=b.round;
  }
  return arm==='P4'?plan4(state):historical.decide(state,arm,last.escort);
}
function safeCommand(cmd){
  const safe={};
  for(const k of ['type','actor','target','to','trace','parcel']){
    if(typeof cmd[k]==='string')safe[k]=cmd[k];
  }
  // Public IDs and coordinates only. Candidate lookup keeps the full native
  // command separately, even if a future ruleset needs more fields.
  return safe;
}
function visibleUnit(e,u){
  const w=e.field.weapon(u);
  return {id:u.id,name:u.name,at:u.at,hp:u.hp,armor:u.equipment.durability,
    ready:u.ready,guarding:u.guarding,min:w.min,max:w.range};
}
function directFrom(foes,at){
  return foes.filter(u=>u.ready&&d(u.at,at)>=u.min&&d(u.at,at)<=u.max)
    .map(u=>u.id).sort();
}
function playerInterface(e,b,order){
  assert.equal(b.side,'player');
  const old=publicView(e,b,order);
  const legal=e.A.legal(b);
  const players=e.field.standing(b,'player').map(u=>visibleUnit(e,u));
  const foes=e.field.standing(b,'enemy').map(u=>visibleUnit(e,u));
  const warnings=[...e.screen.knockdownThreats(b)].map(([target,text])=>{
    const person=players.find(u=>u.id===target);
    const source=person?foes.find(u=>e.screen.say('possibleDown',{
      actor:u.name,target:e.screen.accusative(person.name)
    })===text):null;
    return {target,source:source?.id??null,text};
  });
  const options=legal.map((native,i)=>{
    const cmd=safeCommand(native);
    const unit=players.find(u=>u.id===cmd.actor);
    const reach=unit&&cmd.to&&defensive.has(cmd.type)
      ?{before:directFrom(foes,unit.at),after:directFrom(foes,cmd.to)}
      :null;
    return {id:'o'+i,...cmd,reach};
  });
  const actor=b.active?old.people.find(u=>u.id===b.active):old.actor;
  const fallback=plan4({...old,actor});
  const next=fallback.move??fallback.action;
  const p4=options[legal.findIndex(c=>isDeepStrictEqual(c,next))]?.id??null;
  assert(p4,'Nielegalny albo brakujący, jawny krok planu P4.');
  // Do not send the battle object or the adapter. Copy only the legacy view
  // fields shown on the board, and strip any native-only fields in commands.
  const classic={
    order:[...old.order],ready:[...old.ready],
    people:old.people.map(({id,at,min,max})=>({id,at,min,max})),
    actor,
    foes:old.foes.map(({id,at})=>({id,at})),
    intents:old.intents.map(({foe,kind,target,at,escorts,wounded})=>({
      foe,kind,target,at,escorts:escorts&&[...escorts],wounded
    })),
    groups:old.groups.map(({no,at,step,status})=>({no,at,step,status})),
    cells:[...old.cells],gates:[...old.gates],
    available:Object.fromEntries(Object.entries(old.available).map(([id,{direct,moves}])=>[
      id,{direct:[...direct],moves:moves.map(m=>({...m,order:safeCommand(m.order)}))}
    ]))
  };
  const view={api:API,round:b.round,active:b.active??null,
    ...classic,party:players,enemies:foes,warnings,options,p4};
  return {view,legal};
}

function reactive(view){
  // Fixed opponent: when threatened, choose the first ready marked person
  // (legacy order), prefer a real step out of a currently reachable field,
  // else guard them in place if legal, else follow the public P4 reference.
  // Reach is geometric from the hexes and readiness shown now. Never infer
  // that an enemy will certainly choose a particular target or not move.
  const actor=view.active??view.ready.find(id=>view.warnings.some(w=>w.target===id));
  const warning=view.warnings.find(w=>w.target===actor);
  if(!warning)return view.p4;
  const own=view.options.filter(o=>o.actor===actor);
  const exits=own.filter(o=>o.reach&&(warning.source
    ?o.reach.before.includes(warning.source)&&!o.reach.after.includes(warning.source)
    :o.reach.after.length<o.reach.before.length))
    .sort((a,b)=>a.reach.after.length-b.reach.after.length||
      Number(b.type==='disengage')-Number(a.type==='disengage')||
      a.to.localeCompare(b.to)||a.id.localeCompare(b.id));
  return exits[0]?.id??own.find(o=>o.type==='guard')?.id??view.p4;
}

function classify(e,b,event,after){
  const actor=(e.A.unit(b,event.actor)??e.A.unit(after,event.actor));
  if(!actor||!['player','enemy'].includes(actor.side)||!Number.isInteger(event.roll))throw Error('Brak pełnego natywnego zdarzenia rozstrzygniętego rzutu.');
  return actor.side;
}
function play(e,g,order,arm,{rolls,tag='start'}={}){
  const real=g.battle;
  let b=rolls===undefined?real:forkBattle(real,rolls);
  if(rolls!==undefined){
    assert.notEqual(real.seed,rolls,'Wspólny strumień nie może być natywnym ziarnem tej bitwy.');
    sameBoard(real,b);
  }
  const commands=[],rollTrace=[],choices=[],eventRounds=new Set(),last={};
  let enemyHits=0,enemyBlows=0,knockdowns=0,enemyDamage=0,armorDamage=0, cursor=b.seed;
  const peer=typeof arm==='string'?null:arm.make();
  const label=typeof arm==='string'?arm:arm.name;
  const fail=(error)=>new Error(label+' / '+tag+' / R'+b.round+'/k'+b.step+': '+error.message,{cause:error});
  const send=cmd=>{
    assert(e.A.legal(b).some(c=>isDeepStrictEqual(c,cmd)),
      'Niedozwolony rozkaz: '+JSON.stringify(cmd));
    const before=b;
    b=e.A.dispatch(b,cmd);
    commands.push(cmd);
    const events=delta(before,b);
    if(cmd.type==='attack')assert(events.some(ev=>ev.type==='attack'&&ev.actor===cmd.actor&&ev.target===cmd.target),
      'Brak natywnego zdarzenia po legalnym rozkazie ataku.');
    for(const ev of events){
      if(ev.type!=='attack')continue;
      const die=e.rng.percent(cursor);
      assert.equal(ev.roll,die.value,'Natywny rzut nie zgadza się z następnym zdarzeniem wspólnego strumienia.');
      rollTrace.push(ev.roll);
      cursor=die.seed;
      if(classify(e,before,ev,b)==='enemy'){
        const victim=e.A.unit(before,ev.target)??e.A.unit(b,ev.target);
        if(victim?.side==='player'){
          enemyBlows++;eventRounds.add(ev.round);
          if(ev.hit!=='miss')enemyHits++;
          if(ev.effect?.down)knockdowns++;
          enemyDamage+=ev.effect?.hp??0;
          armorDamage+=ev.effect?.armor??0;
        }
      }
    }
    assert.equal(b.seed,cursor,'Zmiana RNG poza zaobserwowanym atakiem; nie można potwierdzić wspólnych rzutów.');
  };
  try{
    while(!b.outcome){
      assert(b.step<120,'Limit 120 rzeczywistych rozkazów; brak końca.');
      if(b.side==='enemy'){send(e.A.choose(b));continue;}
      if(arms.includes(arm)){
        assert(!b.active,'Historyczny plan zaczyna od pełnej aktywacji.');
        const pick=legacyChoice(e,b,order,arm,last);
        for(const cmd of [pick.move,pick.action].filter(Boolean))if(!b.outcome)send(cmd);
        continue;
      }
      const {view,legal}=playerInterface(e,b,order);
      if(peer?.form==='legacy'){
        assert(!b.active,'Moduł decide() prowadzi pełną aktywację.');
        const pick=peer.decide(view);
        assert(pick&&typeof pick==='object'&&(pick.move||pick.action),'decide() nie zwrócił rozkazu.');
        for(const cmd of [pick.move,pick.action].filter(Boolean))if(!b.outcome)send(cmd);
        continue;
      }
      const richer=arm==='W'||arm==='R+';
      assert(peer||arm==='REAKCJA'||richer,'Nieznana polityka.');
      const answer=richer?extended.decision(extended.projection(e,b,view,legal),arm):peer?peer.decide(view):reactive(view);
      const index=view.options.findIndex(c=>c.id===answer);
      assert(index>=0&&(typeof answer==='string'),'Polityka musi zwrócić ID legalnego rozkazu.');
      if(answer!==view.p4) choices.push({round:b.round,step:b.step,p4:safeCommand(legal[view.options.findIndex(o=>o.id===view.p4)]),
        chosen:safeCommand(legal[index]),publicThreats:view.warnings.map(({target,source})=>({target,source}))});
      send(legal[index]);
    }
  }catch(error){throw fail(error);}
  const campaign=e.B.dispatch(g.campaign,{type:'settle',result:e.A.result(b)});
  const end=campaign.completed.at(-1);
  assert(end&&end.battleId===campaign.report);
  const groups=end.progress.done;
  return {win:groups===3&&!end.units.some(u=>u.dead),groups,end,commands,rollTrace,choices,
    enemyBlows,enemyHits,enemyDamage,armorDamage,knockdowns,roundsWithBlow:eventRounds.size};
}

module.exports={API,arms,engine,setup,sameBoard,legacyChoice,playerInterface,reactive,play};
