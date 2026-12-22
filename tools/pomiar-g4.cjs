'use strict';
// K-T (najlepszy): w każdej rundzie Lena i Miran próbują zaatakować najbliższego
// osiągalnego wroga, a bez ataku podchodzą do wroga albo osłaniają się na miejscu.
// Rekrut osłania widoczny krok, jeśli wymaga osłony i jest w zasięgu; w innych
// sytuacjach preferuje atak na wroga zagrażającego grupie, rannym lub osłaniającym.
// N-S (naiwny): Miran nigdy nie atakuje; osłania pierwszą widoczną grupę
// wymagającą osłony i w razie potrzeby podchodzi do jej następnego kroku.
// Lena i rekrut stosują wtedy prostą regułę najbliższego wroga, a w planie P
// stosują ją wszyscy trzej: szukają ataku, bez ataku podchodzą albo się osłaniają.
// To reguły na jedną aktywację: pozostanie lub jeden legalny ruch, bez
// przeszukiwania dalszych stanów i bez podglądu przyszłych losowań.

const assert = require('node:assert/strict');
const {isDeepStrictEqual} = require('node:util');
const {loadG4, startFord} = require('./przeprawa-runtime.cjs');
// These two historical modules contain the policy, not game code or results.
const {assign, decide} = require('../badania/g4/odtworz/B4N/naive.cjs');
const seeds = require('./pomiar-g4-ziarna.json');
const plans = [
  ['najlepszy', 'K-T'], ['naiwny', 'N-S'], ['wszyscy atakują najbliższego', 'P']
];
const description = [
  'K-T (najlepszy): w każdej rundzie Lena i Miran próbują zaatakować najbliższego osiągalnego wroga, a bez ataku podchodzą do wroga albo osłaniają się na miejscu.',
  'Rekrut osłania widoczny krok, jeśli wymaga osłony i jest w zasięgu; w innych sytuacjach preferuje atak na wroga zagrażającego grupie, rannym lub osłaniającym.',
  'N-S (naiwny): Miran nigdy nie atakuje; osłania pierwszą widoczną grupę wymagającą osłony i w razie potrzeby podchodzi do jej następnego kroku.',
  'Lena i rekrut stosują wtedy prostą regułę najbliższego wroga, a w planie P stosują ją wszyscy trzej: szukają ataku, bez ataku podchodzą albo się osłaniają.',
  'To reguły na jedną aktywację: pozostanie lub jeden legalny ruch, bez przeszukiwania dalszych stanów i bez podglądu przyszłych losowań.'
];

// The historical B4/B4N projection, based on legal moves, current units,
// visible plans and the convoy's step preview. Never pass the RNG to a plan.
function publicView({A, C, field}, b, order) {
  const people = field.standing(b, 'player').map(u => ({
    id: u.id, at: u.at, min: field.weapon(u).min, max: field.weapon(u).range
  }));
  const ready = order.filter(id => people.some(u => u.id === id) && A.unit(b, id).ready);
  const actor = people.find(u => u.id === ready[0]);
  const enemies = field.standing(b, 'enemy');
  const foes = enemies.map(({id, at}) => ({id, at}));
  const intents = enemies.map(u => ({foe: u.id, ...C.intent(b, u)}));
  const groups = C.preview(b).map(g => {
    const shown = g.choices.find(x => !x.reason) || g.choices.find(x => ['enemy', 'escort'].includes(x.reason));
    return {no: g.no, at: g.at, step: shown?.at ?? null,
      status: shown ? (shown.reason || 'available') : 'absent'};
  });
  const commands = A.legal(b);
  const available = Object.fromEntries(ready.map(id => {
    const unit = A.unit(b, id), mine = commands.filter(x => x.actor === id), routes = field.routes(b, unit);
    return [id, {
      direct: mine.filter(x => x.type === 'attack').map(x => x.target),
      moves: mine.filter(x => ['move', 'disengage', 'return'].includes(x.type)).map(x => ({
        order: x, to: x.to, cost: x.type === 'return' ? 1 : routes[x.to].cost,
        attackAllowed: x.type === 'return' || (x.type === 'move' && !field.tied(b, unit))
      }))
    }];
  }));
  const cells = field.cells.filter(hex => !field.terrain(b).blocked.includes(hex));
  return {order, ready, people, foes, intents, groups, actor, available, cells, gates: [...C.bank]};
}

function run(seed, order, arm) {
  const load = loadG4();
  const A = load('../battle/core.cjs'), B = load('../campaign/core.cjs');
  const engine = {A, C: load('../battle/convoy.cjs'), field: load('../battle/field.cjs')};
  const {defaultName: name} = load('../app/pl.json');
  const g = startFord(load, {seed, name, recruit: order[2], hourly: true});
  let b = g.battle, escort, round;
  const orders = [];
  assert.deepEqual(engine.field.standing(b, 'player').map(u => u.id).sort(), [...order].sort());
  const issue = cmd => {
    assert(A.legal(b).some(x => isDeepStrictEqual(x, cmd)), 'Niedozwolony rozkaz: ' + JSON.stringify(cmd));
    b = A.dispatch(b, cmd);
    orders.push(cmd);
  };
  while (!b.outcome) {
    assert(b.step < 120, 'Przekroczono limit bezpieczeństwa adaptera (120 kroków).');
    if (b.side === 'enemy') {
      issue(A.choose(b));
      continue;
    }
    assert(!b.active);
    const v = publicView(engine, b, order);
    if (b.round !== round) {
      escort = assign(v, arm, escort);
      round = b.round;
    }
    const pick = decide(v, arm, escort);
    if (pick.move) issue(pick.move);
    if (pick.action) issue(pick.action);
  }
  const campaign = B.dispatch(g.campaign, {type: 'settle', result: A.result(b)});
  const end = campaign.completed.at(-1);
  assert(end && campaign.report === end.battleId);
  const groups = end.progress.done;
  return {groups, win: groups === 3 && !end.units.some(u => u.dead), orders, end};
}

function measure() {
  const rows = [];
  for (const [set, worlds] of [['testowe', seeds.testowe], ['holdout', seeds.holdout]]) {
    for (const [plan, arm] of plans) {
      const starts = worlds.flatMap(seed => Object.values(seeds.sklady).map(order => run(seed, order, arm)));
      const wins = starts.filter(s => s.win).length;
      const groups = starts.reduce((total, s) => total + s.groups, 0);
      rows.push({plan, set, seeds: worlds.length, starts: starts.length, wins, groups});
    }
  }
  return rows;
}

function printSummary(rows) {
  console.log('Wygrana = trzy rodziny na drugim brzegu i nikt nie poległ. Każde ziarno rozegrano w dwóch składach.');
  const cells = [['Plan', 'Zbiór ziaren', 'Liczba ziaren', 'Wygrane', 'Średnio przeprowadzone grupy rodzin'],
    ...rows.map(r => [r.plan, r.set, String(r.seeds), r.wins + '/' + r.starts,
      (r.groups / r.starts).toFixed(2).replace('.', ',')])];
  const widths = cells[0].map((_, i) => Math.max(...cells.map(row => row[i].length)));
  console.log(cells.map(row => row.map((s, i) => s.padEnd(widths[i])).join(' | ').trimEnd()).join('\n'));
  const [a, b, c, d, e, f] = rows.map(r => r.wins + '/' + r.starts);
  console.log('WYNIK: najlepszy ' + a + ', naiwny ' + b + ', wszyscy atakują ' + c +
    ' (testowe); najlepszy ' + d + ', naiwny ' + e + ', wszyscy atakują ' + f + ' (holdout)');
}

module.exports = {run, measure, publicView};

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i], value = argv[i + 1];
    if (!['--marsz-repo', '--oferta'].includes(name) || !value || value.startsWith('--') || Object.hasOwn(out, name)) {
      throw Error('Użycie: npm run pomiar:g4 -- [--marsz-repo <katalog> | --oferta <id>].');
    }
    out[name] = value;
  }
  if (out['--marsz-repo'] && out['--oferta'] && out['--oferta'] !== 'first-ford') {
    throw Error('Porównanie marszu dotyczy tylko first-ford.');
  }
  return out;
}

function usedRows(rows) {
  return ['testowe','holdout'].flatMap(set => plans.map(([plan, arm]) => {
    const starts = rows.filter(r => r.set === set && r.plan === arm);
    return {set, plan, seeds: seeds[set].length, starts: starts.length,
      wins: starts.filter(r => r.win).length, groups: starts.reduce((sum, r) => sum + r.groups, 0)};
  }));
}

function lineChoices(rows, arms, sets) {
  const pair = set => arms.map(arm => {
    const starts = rows.filter(r => r.set === set && r.plan === arm);
    const average = key => (starts.reduce((total, row) => total + row.choices[key], 0) / starts.length).toFixed(2);
    return arm + ' ' + average('chosen') + '/' + average('forced');
  }).join(', ') + ' (' + set + ')';
  return 'WYBOR: średnio z wyborem/wymuszone; ' + sets.map(pair).join('; ');
}

function main(argv) {
  const args = flags(argv);
  const {arms, sets, matrix, line4} = require('./pomiar-g4-decyzje.cjs');
  const {measureChoice} = require('./pomiar-g4-wybor.cjs');
  const oferta = args['--oferta'];
  if (oferta && oferta !== 'first-ford') {
    const {startOffer} = require('./pomiar-g4-oferta.cjs');
    const start = (load, options) => startOffer(load, {...options, oferta});
    const rows = matrix({load: loadG4(), start, publicView});
    console.log('Oferta: ' + oferta);
    printSummary(usedRows(rows));
    return;
  }
  console.log(description.join('\n'));
  // The original three-plan measure, its adapter and the WYNIK line are unchanged.
  const historical = measure();
  printSummary(historical);
  const engine = {load: loadG4(), start: startFord, publicView};
  const current = matrix(engine, {measureChoices: measureChoice});
  assert.deepEqual(usedRows(current), historical, 'Rozszerzenie zmieniło wynik starych planów.');
  console.log(line4(current));
  console.log(lineChoices(current, arms, sets));
  const {compareMarch, lineMarch} = require('./pomiar-g4-marsz.cjs');
  console.log(lineMarch(current, compareMarch(current, args['--marsz-repo'], engine, measureChoice)));
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('Błąd pomiaru: ' + error.message);
    process.exitCode = 1;
  }
}
