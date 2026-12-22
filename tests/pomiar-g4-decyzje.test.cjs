'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {loadG4, startFord} = require('../tools/przeprawa-runtime.cjs');
const {publicView} = require('../tools/pomiar-g4.cjs');
const {plan4} = require('../tools/pomiar-g4-decyzje.cjs');
const {decide} = require('../badania/g4/odtworz/B4N/naive.cjs');

const order = ['lena', 'miran', 'ira'];
function fixture(seed = 1930174656) {
  const load = loadG4();
  const engine = {A: load('../battle/core.cjs'), C: load('../battle/convoy.cjs'), field: load('../battle/field.cjs')};
  const b = startFord(load, {seed, name: 'Próba osłony', recruit: 'ira'}).battle;
  return {b, engine};
}

test('Plan 4 nie zmienia polityki P przy przeciwniku, również bez ataku z miejsca', () => {
  const {b, engine} = fixture();
  const view = publicView(engine, b, order);
  assert(view.foes.length);
  assert.equal(view.available[view.actor.id].direct.length, 0);
  assert.deepEqual(plan4(view), decide(view, 'P', null));
});

test('Plan 4 bez wrogów podchodzi do najbliższej rodziny i wykonuje legalną osłonę', () => {
  const {b, engine} = fixture();
  b.units = b.units.filter(u => u.side === 'player');
  b.round = 4;
  b.convoy.reserveUnit = null;
  b.convoy.families = [{no: 1, at: 'C3', done: false}, {no: 2, at: 'E7', done: false}];
  const {A, C, field} = engine;
  const view = publicView(engine, b, order);
  assert.deepEqual(view.foes, []);
  const pick = plan4(view);
  const {group, actor, q, move, action} = pick;
  assert.equal(group, 1);
  assert(move, 'Plan nie może wybrać postoju w tym ustawieniu');
  assert.deepEqual(action, {type: 'guard', actor});
  assert(field.dist(move.to, q) < field.dist(view.actor.at, q));
  assert(A.legal(b).some(x => JSON.stringify(x) === JSON.stringify(move)));
  const moved = A.dispatch(b, move);
  assert(A.legal(moved).some(x => JSON.stringify(x) === JSON.stringify(action)));
  const next = A.dispatch(moved, action);
  const u = A.unit(next, actor);
  assert(u.at === move.to && C.escorting(next, u));
  assert.equal(C.preview(next).find(g => g.no === group)?.choices.find(c => !c.reason)?.at, q);
});

const {choiceWitness} = require('../tools/pomiar-g4-wybor.cjs');
function choiceCase(hero, enemy, family) {
  const {b, engine} = fixture();
  b.round = 4;
  b.active = 'lena';
  b.convoy.reserveUnit = null;
  b.convoy.families = [{no: 1, at: family, done: false}];
  b.units = b.units.filter(u => u.id === 'lena' || u.id === 'foe:0');
  engine.A.unit(b, 'lena').at = hero;
  engine.A.unit(b, 'foe:0').at = enemy;
  return {b, engine};
}


test('WYBOR: legalne cios i osłona z tego samego heksu zmieniają krok rodziny', () => {
  const {b, engine} = choiceCase('C4', 'D4', 'B3');
  const before = structuredClone(b);
  const w = choiceWitness(engine, b, 'lena');
  assert.equal(w.move, null);
  assert.equal(w.at, 'C4');
  assert.deepEqual(w.changed, [{no: 1, prev: null, next: 'C3'}]);
  assert.deepEqual(b, before);
  assert.deepEqual(choiceWitness(engine, {...b, seed: 1}, 'lena'), w);
});

test('WYBOR: legalne cios i osłona bez skutku dla kroku to aktywacja wymuszona', () => {
  const {b, engine} = choiceCase('C3', 'D3', 'C4');
  assert(engine.A.legal(b).some(c => c.type === 'attack'));
  assert(engine.A.legal(b).some(c => c.type === 'guard'));
  assert.equal(choiceWitness(engine, b, 'lena'), null);
});

test('oferta pierwsza zachowuje start, nieznana i nieobsługiwana nie uruchamiają zastępstwa', () => {
  const {startOffer} = require('../tools/pomiar-g4-oferta.cjs');
  const load = loadG4(), options = {seed: 36, name: 'Test brodu'};
  assert.deepEqual(startOffer(load, {...options, oferta: 'first-ford'}), startFord(load, options));
  assert.throws(() => startOffer(load, {...options, oferta: 'nie-ma-takiej'}), /Nie ma oferty brodu.*contracts\.json/);
  const B = load('../campaign/core.cjs'), F = load('../app/flow.cjs');
  let game = F.open(B.create({name: options.name, seed: options.seed, homeMode: 'mobile', stewardship: true, settlement: 'crew'}));
  for(const command of [{type:'hire',id:'ira'},{type:'accept',offerId:'southern-ford'}]) game = F.transition(game, command);
  while(game.campaign.travel) game = F.transition(game, {type:'tick',hours:1});
  game = F.transition(game, {type:'begin'});
  assert.equal(game.battle.enemyId, 'swarm');
  if (game.battle.convoy?.moving) {
    assert.deepEqual(startOffer(load, {...options, oferta:'southern-ford'}), game);
  } else {
    assert.throws(() => startOffer(load, {...options, oferta:'southern-ford'}), /bród klasyczny.*battle\/core\.cjs:71/);
  }
});

test('WYBOR odczytuje rzeczywisty krok końca rundy, bez przechodzenia do kolejnej decyzji', () => {
  const {b, engine} = choiceCase('C4', 'D4', 'B3');
  engine.A.unit(b, 'foe:0').ready = false;
  const w = choiceWitness(engine, b, 'lena');
  assert.deepEqual(w.changed, [{no: 1, prev: null, next: 'C3'}]);
  assert.equal(b.round, 4);
});
