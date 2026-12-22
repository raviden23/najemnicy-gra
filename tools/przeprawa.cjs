'use strict';

function start(load, {seed = 36, name = 'Pierwsza przeprawa', oferta} = {}) {
  const {startFord}=require('./przeprawa-runtime.cjs');
  const game = oferta && oferta !== 'first-ford'
    ? require('./pomiar-g4-oferta.cjs').startOffer(load, {seed, name, oferta})
    : startFord(load, {seed, name});
  if (game.battle?.offerId === 'first-ford' && game.battle.enemyId === 'raiders') {
    game.battle = load('../battle/busy-hands.cjs').start(game.battle);
  }
  return game;
}

function createFord(options) {
  const {loadG4}=require('./przeprawa-runtime.cjs');
  const load = loadG4(), game = start(load, options);
  const {show, commands, step} = require('./cli.cjs').createSession(game, load, true);
  return {show, commands, step};
}

function create(options={}) {
  if(options.scenario==='mala'||options.scenario==='dwa-przesmyki'||options.scenario==='ogien')return require('../app/przy-mnie.cjs').create(options);
  const base = require('../app/hex-scene.cjs');
  const {variantScenario,comboFactory,cellMarker,unitMarker,comboReadout,comboEvent}=require('../app/hex-variant-index.cjs');
  const scenario = options.scenario==='heksy-85'?base
   : options.scenario==='heksy-93'?base.formationsScene
   : options.scenario==='heksy-102'?base.moraleScene
   : options.scenario ?? variantScenario(options.variant) ?? (options.counterattack?base.formationsScene:options.pool==='split'?base.magicScene:require('../app/hex-scene-riders.cjs'));
  const core = require('../app/hex-core.cjs');
  const g = core.create({comboFactory,...options, scenario, name: options.name ?? scenario.name});
  if(!scenario.formations){
   const {coord}=require('../app/hex-screen.cjs');
   const {vantageLines}=require('../app/hex-position-readout.cjs');
   const commands=()=>g.actions().map(c=>{
    const tip=vantageLines(g.fact(),g.preview(c).position,coord,c.odds);
    return g.idFor(c)+'. '+g.label(c)+(tip.length?' · '+tip.join(' · '):'');
   }).join('\n');
   return {...g,commands,step(input){return /^rozkazy$/i.test(String(input).trim())?commands():g.step(input);}};
  }
  const {coord,decisionSummary,moveRiskLine,positionLines,characterLines,responseEvents,positionalSummary,moraleEventLine}=require('../app/hex-screen.cjs');
  const {moraleText,enemyOrders,finalGroupHistory,numbersText,breakdownLines,nearBreakText,exitLines}=require('../app/hex-morale-readout.cjs');
  const {interruptionLine,magicFinishLine,groupIdentity,magicJournal,ownMagic,preparingMagic,spellLines}=require('../app/hex-magic-readout.cjs');
  const moraleMode=Boolean(scenario.morale),magicMode=Boolean(scenario.magic),comboMode=scenario.magicCombo;
  const preparation=u=>preparingMagic(u,comboMode);
  const {weaponText}=require('../app/hex-readout.cjs');
  const step = g.step;
  let latestStart = null;
  function show(){
   const f=g.fact(), events=f.events, visible=e=>!f.finish||e.type!=='groupOrder';
   const base=g.show({skipRecentGroupOrders:Boolean(f.finish)});
   const projected=()=>{
    const header=f.finish?[...(magicMode?[magicFinishLine(f)].filter(Boolean):breakdownLines(f.breakdown)),...exitLines(f.units)]:['Rozkazy oddziałów wroga:',...enemyOrders(f).map((row,i)=>(magicMode?'G'+(i+1)+' · ':'')+row)];
    const status=f.units.filter(u=>u.hp>0&&!u.escaped&&!u.retreated).map(u=>[u.id+' · '+moraleText(u),nearBreakText(u)].filter(Boolean).join(' · '));
    if(magicMode&&!f.finish){
     header.push('Magowie:');
     for(const u of f.units.filter(u=>u.hp>0&&!u.retreated&&!u.escaped&&u.magic)){
      const details=[...ownMagic(u),preparation(u)].filter(Boolean);
      if(details.length)header.push(u.id+' · '+details.join(' '));
     }
     header.push('Tarcza między magiem a celem zatrzymuje pocisk także po własnej stronie. Hak lub pchnięcie przerywa przygotowanie, jeśli przesunie maga.');
    }
    if(status.length)header.push('Morale na polu:',...status);
    const marked=comboMode?f.cells.flatMap(p=>{const m=cellMarker(p,f.tick);return m?[[coord(p.id),m]]:[];}):[];
    if(marked.length)header.push('Aktywne pola: '+marked.map(([at,m])=>at+' · '+m.text).join('; ')+'.');
    const unitMarks=comboMode?f.units.filter(u=>u.hp>0&&!u.retreated&&!u.escaped&&unitMarker(u)):[];
    if(unitMarks.length)header.push('Znaki na postaciach: '+unitMarks.map(u=>u.id+' · '+unitMarker(u).text).join('; ')+'.');
    const mapMarks=[...marked,...unitMarks.map(u=>[coord(u.at),unitMarker(u)])];
    const rows=base.split('\n').map((row,i)=>{
     if(i>=4&&i<4+scenario.height&&mapMarks.length)return mapMarks.reduce((line,[at,m])=>line.replace(new RegExp('(^|\\s)'+at+':([^\\s]+)'),(_,space,txt)=>space+at+':'+(txt==='·'||txt==='#'?m.mark:txt+'+'+m.mark)),row);
     if(!magicMode||!row.startsWith('Wróg: '))return row;
     const u=f.units.find(unit=>row.startsWith('Wróg: '+unit.id+' ')), group=groupIdentity(f,u);
     return group?row+' · '+group.mark+' '+group.name:row;
    }); rows.splice(4,0,...header);return rows.join('\n');
   };
   const appendFinal=out=>{
    if(!f.finish)return out;
    if(magicMode){const rows=magicJournal(g,events,comboMode?comboEvent:undefined);out+='\nPrzebieg czarów:\n'+(rows.length?rows:['Nie użyto czarów.']).join('\n');}
    const history=finalGroupHistory(g,f);
    return history.length?out+'\nZmiany rozkazów oddziałów:\n'+history.join('\n'):out;
   };
   if(latestStart===null||latestStart>=events.length)return appendFinal(moraleMode?projected():base);
   const tail = '\n'+events.slice(-7).filter(visible).map(g.explain).join('\n');
   const main=moraleMode?projected():base;
   if(!main.endsWith(tail))return appendFinal(main);
   return appendFinal(main.slice(0,-tail.length)+'\nOstatni rozkaz i odpowiedzi:\n'+responseEvents(events,latestStart).filter(visible).map(e=>comboMode&&/^(bridge|embers|fracture|combo)/.test(e.type)?comboEvent(g,e):moraleMode?moraleEventLine(g,e):g.explain(e)).join('\n'));
  }
  function afterOrder(before){
   const after = g.fact().events.length;
   latestStart = after > before ? before : null;
  }
  function commands(){
   const f=g.fact();
   return g.actions().map(c=>{
    const d=g.preview(c),tip=decisionSummary(f,d,{counterattack:Boolean(options.counterattack),magic:magicMode,combo:comboMode});
    // Odds are part of the shared summary; keep the legacy attack title and its distance.
    const label=c.type==='attack'?g.label(c).split(' · trafienie ')[0]:g.label(c);
    return g.idFor(c)+'. '+label+(tip?' · '+tip:'');
   }).join('\n');
  }
  return {...g,show,commands,order(c){
   const before=g.fact().events.length, result=g.order(c);
   afterOrder(before);
   return result;
  },step(input){
   const text=String(input).trim();
   const card=text.match(/^posta[ćc] (.+)$/i);
   if(card){
    const who=g.fact().units.find(u=>u.hp>0&&!u.escaped&&!u.retreated&&u.id.toLocaleLowerCase('pl')===card[1].toLocaleLowerCase('pl'));
    if(!who)throw Error('Brak takiej postaci na polu.');
    return [who.id+' · '+weaponText(core.weapons[who.weapon]),...characterLines(who),...(moraleMode?[moraleText(who)]:[]),...(magicMode?[...ownMagic(who),preparation(who)].filter(Boolean):[])].join('\n');
   }
   const pre=text.match(/^podgl[ąa]d (\d+)$/i);
   if(pre){
    const d=g.preview(pre[1]);
    if(d.action.type==='move'&&d.action.reactions?.length)return [g.label(d.action),'Trasa: '+d.route.map(coord).join(' → '),...d.action.reactions.map(moveRiskLine),'Po rozkazie pozostanie '+(d.remaining.shared??d.remaining.move)+' PA na krok.'].join('\n');
    if(moraleMode){
     if(magicMode&&d.spell)return [g.label(d.action),...spellLines(d)].join('\n');
     const nums=[numbersText(d.numbers??d.effect?.numbers),...(d.moraleRisk??[]).map(r=>nearBreakText({id:r.actor,nearBreak:r}))].filter(Boolean).join('\n');
     if(d.effect)return [g.label(d.action),...positionLines(d),...(comboMode?comboReadout(g.fact(),d):[]),magicMode?interruptionLine(d,g.fact().units.find(u=>u.id===d.action.target)):'',nums].filter(Boolean).join('\n');
     const overlay=comboMode?comboReadout(g.fact(),d):[];
     if(nums||overlay.length)return [step(input),nums,...overlay].filter(Boolean).join('\n');
    }
    if(d.effect)return [g.label(d.action),...positionLines(d)].join('\n');
   }
   if(text==='stan')return show();
   if(text==='rozkazy')return commands(true);
   if(text==='pomoc')return step(input)+' „postać IMIĘ” pokazuje wyposażenie i umiejętności.';
   if(/^\d+$/.test(text)){
    const before=g.fact().events.length,result=step(input);
    afterOrder(before);
    return result===null?null:show();
   }
   return step(input);
  }};
}
async function main(){
  const args=process.argv.slice(2), options={seed:36};
  for(let i=0;i<args.length;i++){
    if(args[i]==='--mala'&&!options.scenario)options.scenario='mala';
    else if(args[i]==='--srednia'&&!options.scenario)options.scenario='dwa-przesmyki';
    else if(args[i]==='--ogien'&&!options.scenario)options.scenario='ogien';
    else if(args[i]==='--heksy-102'&&!options.scenario)options.scenario='heksy-102';
    else if(args[i]==='--heksy-93'&&!options.scenario)options.scenario='heksy-93';
    else if(args[i]==='--heksy-85'&&!options.scenario)options.scenario='heksy-85';
    else if(args[i]==='--osobne'&&!options.pool)options.pool='split';
    else if(['--pekniecie','--zar','--kladka'].includes(args[i])&&!options.scenario&&!options.variant)options.variant={'--pekniecie':'fracture','--zar':'embers','--kladka':'bridge'}[args[i]];
    else if(args[i]==='--seed'&&/^\d+$/.test(args[i+1]))options.seed=Number(args[++i]);
    else throw Error('Użycie: node tools/przeprawa.cjs [--seed N] [--heksy-85|--heksy-93|--heksy-102|--mala|--srednia|--ogien] [--osobne] [--pekniecie|--zar|--kladka]');
  }
  if(options.variant&&(options.scenario||options.pool==='split'))throw Error('Wariant magii jest oddzielną bitwą ze wspólną pulą PA.');
  const session=create(options);
  const rl=require('node:readline').createInterface({input:process.stdin,crlfDelay:Infinity});
  const screen=()=>console.log(session.show()+'\n'+session.commands(false)+'\n'+(['mala','dwa-przesmyki','ogien'].includes(options.scenario)?'stan • rozkazy • pomoc • wyjdź':'stan • rozkazy • podgląd N • zasięg IMIĘ • pomoc • wyjdź'));
  screen();
  for await(const line of rl){
    if(['wyjdz','wyjdź','exit'].includes(line.trim().toLowerCase()))break;
    if(!line.trim())continue;
    try{const r=session.step(line);if(r!==null)console.log(r);else screen();}
    catch(e){console.error(e.message);}
    if(!session.commands(true))break;
  }
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports = {create, createFord, start};
