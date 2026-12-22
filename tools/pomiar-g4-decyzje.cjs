'use strict';

const assert = require('node:assert/strict');
const {isDeepStrictEqual} = require('node:util');
const archive = require('../badania/g4/odtworz/B4N/naive.cjs');
const policy = require('../badania/g4/odtworz/B4N/policy.cjs');
const cases = require('./pomiar-g4-ziarna.json');

const arms = ['K-T', 'N-S', 'P', 'P4'];
const sets = ['testowe', 'holdout'];
const movesForGuard = new Set(['move', 'return']);

// Keep P exactly while an enemy stands. Once the board is empty, use only
// the nearest displayed family and its public step; the policy sees no RNG.
function plan4(v) {
  if (v.foes.length) return archive.decide(v, 'P', null);
  const {id: actor, at} = v.actor;
  const family = [...v.groups].filter(g => g.step && ['available', 'escort'].includes(g.status))
    .sort((a, b) => policy.d(at, a.at) - policy.d(at, b.at) || a.no - b.no)[0];
  const spots = [{to: at, cost: 0, order: null},
    ...v.available[actor].moves.filter(m => movesForGuard.has(m.order.type))];
  const tie = (a, b) => a.cost - b.cost || Number(!!a.order) - Number(!!b.order) ||
    Number(a.order?.type === 'return') - Number(b.order?.type === 'return') || a.to.localeCompare(b.to);
  let best = spots[0];
  if (family) {
    const distance = x => policy.d(x.to, family.step);
    best = spots.filter(x => distance(x) <= 1).sort(tie)[0] ??
      spots.filter(x => distance(x) < policy.d(at, family.step))
        .sort((a, b) => distance(a) - distance(b) || tie(a, b))[0] ?? best;
  }
  return {actor, group: family?.no ?? null, q: family?.step ?? null, from: at,
    to: best.to, move: best.order, action: {type: 'guard', actor}};
}

// Supplemental runner: reuses the historical public view and policy, but
// accepts an independently assembled runtime. Original B4N runner is untouched.
function runPlan({load, start, publicView, observe}, seed, order, arm) {
  assert(arms.includes(arm), 'Nieznany plan: ' + arm);
  const A = load('../battle/core.cjs'), B = load('../campaign/core.cjs');
  const engine = {A, C: load('../battle/convoy.cjs'), field: load('../battle/field.cjs')};
  const {defaultName: name} = load('../app/pl.json');
  const game = start(load, {seed, name, recruit: order[2], hourly: true});
  let b = game.battle, round, escort, empty = 0, familyMoves = 0;
  const orders = [];
  assert.deepEqual(engine.field.standing(b, 'player').map(u => u.id).sort(), [...order].sort());
  function issue(cmd) {
    assert(A.legal(b).some(x => isDeepStrictEqual(x, cmd)), 'Niedozwolony rozkaz: ' + JSON.stringify(cmd));
    b = A.dispatch(b, cmd);
    orders.push(cmd);
  }
  while (!b.outcome) {
    assert(b.step < 120, 'Przekroczono limit bezpieczeństwa adaptera (120 kroków).');
    if (b.side === 'enemy') {
      issue(A.choose(b));
      continue;
    }
    assert(!b.active);
    const v = publicView(engine, b, order);
    const emptyBoard = v.foes.length === 0;
    if (emptyBoard) empty++;
    if (arm !== 'P4' && b.round !== round) {
      escort = archive.assign(v, arm, escort);
      round = b.round;
    }
    const pick = arm === 'P4' ? plan4(v) : archive.decide(v, arm, escort);
    if (observe) observe(engine, b, v, pick);
    if (arm === 'P4' && emptyBoard && pick.group !== null && pick.move) familyMoves++;
    if (pick.move) issue(pick.move);
    if (pick.action) issue(pick.action);
  }
  const campaign = B.dispatch(game.campaign, {type: 'settle', result: A.result(b)});
  const end = campaign.completed.at(-1);
  assert(end && campaign.report === end.battleId);
  const groups = end.progress.done;
  return {groups, win: groups === 3 && !end.units.some(u => u.dead), orders, end, empty, familyMoves};
}

function matrix(engine, {legacy, measureChoices} = {}) {
  const rows = [];
  for (const set of sets) for (const seed of cases[set]) {
    for (const [crew, order] of Object.entries(cases.sklady)) for (const plan of arms) {
      const choices = {chosen: 0, forced: 0};
      const observe = measureChoices && ((rules, b, view, pick) => {
        choices[measureChoices(rules, b, view, pick) ? 'chosen' : 'forced']++;
      });
      const {groups, win, orders, end, empty, familyMoves} =
        runPlan({...engine, observe}, seed, order, plan);
      if (legacy && plan !== 'P4') {
        assert.deepEqual(legacy(seed, order, plan), {groups, win, orders, end},
          [set, seed, crew, plan].join('/'));
      }
      rows.push({set, seed, crew, plan, groups, win, outcome: end.outcome,
        fallen: end.units.filter(u => u.dead).length,
        leastHP: Math.min(...end.units.map(u => u.hp)),
        empty, familyMoves, ...(observe ? {choices} : {})});
    }
  }
  return rows;
}

function line4(rows) {
  const one = set => {
    const inSet = rows.filter(r => r.set === set && r.plan === 'P4');
    return inSet.filter(r => r.win).length + '/' + inSet.length + ' (' + set + ')';
  };
  return 'WYNIK4: plan 4 ' + sets.map(one).join(', ');
}

module.exports = {arms, sets, plan4, runPlan, matrix, line4};
