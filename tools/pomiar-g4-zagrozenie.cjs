'use strict';

const assert = require('node:assert/strict');
const {isDeepStrictEqual} = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const {loadG4} = require('./przeprawa-runtime.cjs');
const {publicView} = require('./pomiar-g4.cjs');
const {runPlan, arms, sets} = require('./pomiar-g4-decyzje.cjs');
const {startOffer} = require('./pomiar-g4-oferta.cjs');
const worlds = require('./pomiar-g4-ziarna.json');

const labels = {
  merc: 'ciosy w najemników', families: 'ciosy w rodziny', wounds: 'rany',
  downs: 'upadki', hp: 'ubytek PŻ', armor: 'ubytek pancerza', lost: 'rodziny utracone', strikeRounds: 'rundy z ciosem',
  idleRounds: 'rundy bierne', first: 'pierwszy cios w rundzie'
};
const effectRound = (bag, round) => bag.add(round);

// The feed retains 128 entries and omits step numbers. Match its unchanged
// prefix/suffix rather than subtracting lengths (which fails at the cap).
function delta(before, after) {
  const a = before.feed, b = after.feed;
  if (a.length + b.length === 0) return [];
  for (let common = Math.min(a.length, b.length); common >= 0; common--) {
    if (isDeepStrictEqual(a.slice(a.length - common), b.slice(0, common))) return b.slice(common);
  }
  throw Error('Brak wspólnego zapisu zdarzeń G4.');
}

function counter({A, field}, start) {
  const rounds = new Set(), affected = new Set(), strike = new Set();
  const hits = [], blocks = [], restrictions = [], arrivals = [];
  const counts = {merc: 0, families: 0, wounds: 0, downs: 0, lost: 0,
    hp: 0, armor: 0, misses: 0, stress: 0};
  let last = start, finishByHit = false;
  function record(before, cmd, next) {
    assert.equal(before, last, 'Pominięty stan w taśmie zagrożenia.');
    if(field.standing(before, 'enemy').length)rounds.add(before.round);
    const fresh = delta(before, next);
    const byEnemy = A.unit(before, cmd.actor)?.side === 'enemy';
    for (const e of fresh) {
      if (e.type === 'fordReserve') arrivals.push({round:e.round, actor:e.actor, at:e.to});
      if(byEnemy&&e.actor===cmd.actor&&e.to&&['move','return','disengage','pasteMove'].includes(e.type)){
        // Isolate the actually executed change of occupied tile, so a round
        // refresh cannot masquerade as an effect of the enemy's movement.
        const occupied={...before,units:before.units.map(u=>u.id===e.actor?{...u,at:e.to}:u)};
        for(const u of field.standing(before,'player')){
          const usable=field.routes(occupied,u);
          const lost=Object.keys(field.routes(before,u)).filter(at=>!Object.hasOwn(usable,at));
          const blockedTraces=field.readyPaths(occupied,u).filter(tr=>tr.reason==='blocked'&&tr.start===e.to);
          const openBefore=new Set(field.readyPaths(before,u).filter(tr=>!tr.reason).map(tr=>tr.id));
          const closed=blockedTraces.filter(tr=>openBefore.has(tr.id)).map(tr=>tr.id);
          if(lost.length||closed.length){
            restrictions.push({round:e.round,actor:e.actor,target:u.id,to:e.to,lost,closed});
            effectRound(affected,e.round);
          }
        }
      }
      if (e.type === 'familyWait') {
        const occupied = e.choices.filter(c => c.reason === 'enemy' && c.foe);
        if (occupied.length) {
          blocks.push({round:e.round, family:e.no, at:e.at, occupied});
          effectRound(affected, e.round);
        }
      }
      if (e.type !== 'attack' || A.unit(before, e.actor)?.side !== 'enemy') continue;
      const u = A.unit(before, e.target), v = A.unit(next, e.target);
      // This variant makes only units legal targets. Do not turn an occupied
      // family tile or a sunset into a blow to a family.
      assert(u?.side === 'player' && v, 'Nowy rodzaj celu ciosu wroga: sprawdź spis G4.');
      assert(e.effect && Number.isInteger(e.effect.hp) && Number.isInteger(e.effect.armor), 'Brak skutku rzeczywistego ciosu.');
      counts.merc++;
      counts.misses += Number(e.hit === 'miss');
      counts.hp += e.effect.hp;
      counts.armor += e.effect.armor;
      counts.stress += e.effect.stress + e.effect.shaken.length;
      // Wounding and falling are separate. A newly wounded person at zero
      // HP is a fall, not a second wound; the engine's effect.wound agrees.
      const wound = u.injury !== 'wound' && v.injury === 'wound' && v.hp > 0;
      const down = u.hp > 0 && v.hp === 0;
      counts.wounds += Number(wound);
      counts.downs += Number(down);
      hits.push({id:before.step+1, round:e.round, actor:e.actor, target:e.target,
        actorName:A.unit(before,e.actor).name, targetName:u.name, hit:e.hit,
        hp:e.effect.hp, armor:e.effect.armor, wound, down, fromReserve:!!e.ford?.fromReserve,
        targetEscort:e.ford?.targetEscort??[], targetWound:!!e.ford?.targetWound});
      effectRound(strike, e.round);
      effectRound(affected, e.round);
      if (down && next.outcome && !field.standing(next,'player').length) finishByHit = true;
    }
    // Native G4 families have no HP, death event or deletion. A future rule
    // must be made explicit; do not silently interpret it as a zero.
    const currentFamilies = new Set(next.convoy.families.map(g=>g.no));
    assert(before.convoy.families.every(g=>currentFamilies.has(g.no)), 'Zniknęła rodzina: zmieniono schemat zagrożenia w grze.');
    if (byEnemy && cmd.type === 'attack') assert(fresh.some(e=>e.type==='attack'&&e.actor===cmd.actor),
      'Rozkaz ciosu wroga nie ma zdarzenia wykonania.');
    last = next;
    return fresh;
  }
  function result() {
    const reason = last.convoy.reason?.kind ?? null;
    const end = last.outcome ? {
      outcome:last.outcome, reason, cause: last.outcome==='win'?'brak-porazki':
        reason==='noEscort'&&finishByHit?'wrog':'inne',
      stranded:last.progress.total-last.progress.done
    } : null;
    return {...counts, strikeRounds:strike.size, idleRounds:[...rounds].filter(x=>!affected.has(x)).length,
      enemyRounds:rounds.size, first:hits[0]?.round??null, hits:[...hits], blocks:[...blocks], restrictions:[...restrictions], arrivals:[...arrivals], end};
  }
  return {record,result};
}

function trace({load, oferta = 'first-ford'}, seed, order, plan, collectFrames = false) {
  const A = load('../battle/core.cjs'), field = load('../battle/field.cjs'), F = load('../app/flow.cjs');
  const start = (load, options) => startOffer(load, {...options, oferta});
  const run = runPlan({load, start, publicView}, seed, order, plan);
  let g = start(load, {seed, name:load('../app/pl.json').defaultName, recruit:order[2], hourly:true});
  let previous = g.battle;
  const meter = counter({A,field}, previous);
  const frames = [];
  for (const cmd of run.orders) {
    const next = A.dispatch(previous, cmd);
    meter.record(previous, cmd, next);
    if (collectFrames) {
      const changed = F.transition(g, cmd, true);
      if (next.outcome) assert(!changed.battle);
      else assert.deepEqual(changed.battle, next);
      // Browser paints every command. The text client completes its whole
      // enemy chain before returning from the player's command.
      frames.push({id:next.step, round:next.round, battle:!!changed.battle,
        terminal:changed.battle?.side!=='enemy', g:changed});
      g = changed;
    }
    previous = next;
  }
  assert.equal(previous.outcome, run.end.outcome);
  assert.equal(previous.progress.done, run.groups);
  return {...meter.result(), ...(collectFrames?{frames}:{})};
}

function dataset(load, oferta) {
  const rows = [];
  for (const set of sets) for (const seed of worlds[set]) {
    for (const [crew, order] of Object.entries(worlds.sklady)) for (const plan of arms) {
      rows.push({set, seed, crew, plan, ...trace({load, oferta}, seed, order, plan)});
    }
  }
  return rows;
}
function distribution(values) {
  const actual = values.filter(x=>x!==null).sort((a,b)=>a-b);
  const n=actual.length;
  return {median:n?(actual[(n-1)>>1]+actual[n>>1])/2:null,
    min:n?actual[0]:null,max:n?actual.at(-1):null,without:values.length-n};
}
function formatted(d) {
  return d.median===null ? 'brak ('+d.without+'/'+d.without+')' :
    d.median+' ['+d.min+'–'+d.max+']'+(d.without?' (bez: '+d.without+')':'');
}
function summarize(rows) {
  const summary = Object.fromEntries(arms.map(plan=>[plan,Object.fromEntries(sets.map(set=>{
    const slice=rows.filter(r=>r.plan===plan&&r.set===set);
    return [set,Object.fromEntries(Object.keys(labels).map(key=>[key,distribution(slice.map(r=>r[key]))]))];
  }))]));
  const lines=arms.map(plan=>'ZAGROZENIE '+plan+': '+Object.entries(labels).map(([key,label])=>
    label+' '+sets.map(set=>formatted(summary[plan][set][key])).join(' | ')
  ).join(', ')+' (testowe | holdout); Δ mediany wobec N-S: '+['merc','hp','armor'].map(key=>
    labels[key]+' '+sets.map(set=>summary[plan][set][key].median-summary['N-S'][set][key].median).join(' | ')
  ).join(', '));
  return {summary,lines};
}

function options(args) {
  const opts = {oferta:'first-ford', output:'wyniki-kontroli/zagrozenie.md', screen:true};
  for (let i=0;i<args.length;i++) {
    const key=args[i];
    if(key==='--bez-ekranu'){opts.screen=false;continue;}
    const value=args[++i];
    if (!['--oferta','--out'].includes(key)||!value||value.startsWith('--')) {
      throw Error('Użycie: npm run pomiar:zagrozenie -- [--oferta <id>] [--bez-ekranu] [--out <plik>].');
    }
    opts[key==='--oferta'?'oferta':'output']=value;
  }
  return opts;
}
function report(rows, visibility) {
  const {lines} = summarize(rows);
  const text = ['# G4: pomiar zagrożenia i widoczności ciosów','',
    'Miary: mediana [minimum–maksimum] na bitwę; pierwsza runda podana dla bitew z ciosem, brak pokazany osobno.','',
    ...lines.map(line=>'- '+line),'',
    '| Zbiór | Ziarno | Skład | Plan | Ciosy | Pudła | Utrata PŻ | Utrata pancerza | Rany | Upadki | R. aktywnego wroga | R. bierne | Pierwsza runda | Zablokowane grupy | Ograniczenia ruchu | Rezerwa | Wynik / gałąź / przyczyna |',
    '|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|'];
  for(const r of rows)text.push('| '+[r.set,r.seed,r.crew,r.plan,r.merc,r.misses,r.hp,r.armor,r.wounds,r.downs,r.enemyRounds,r.idleRounds,
    r.first??'brak',r.blocks.length,r.restrictions.length,r.arrivals.length,[r.end.outcome,r.end.reason,r.end.cause].join(' / ')].join(' | ')+' |');
  if(visibility)text.push('',...visibility.markdown);
  return text.join('\n')+'\n';
}

async function main() {
  const opts=options(process.argv.slice(2)), load=loadG4();
  const rows=dataset(load, opts.oferta);
  const visibility=opts.screen ? await require('./pomiar-g4-ciosy.cjs').scan(load, opts.oferta) : null;
  const file=path.resolve(opts.output);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,report(rows,visibility));
  for(const line of summarize(rows).lines)console.log(line);
  if(visibility)console.log(visibility.line);
}
module.exports={counter,delta,trace,dataset,distribution,summarize,report};
if(require.main===module)main().catch(error=>{console.error('Błąd pomiaru: '+error.message);process.exitCode=1;});
