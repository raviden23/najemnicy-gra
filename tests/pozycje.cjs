'use strict';
// Node.js 22+ • Uruchomienie: node pozycje.cjs "katalog z rozpakowanymi źródłami v0.1" > proba.csv
// Skrypt kieruje grą przez normalne rozkazy. Nie modyfikuje źródeł, reguł ani stanu zapisu.
const path = require('node:path');
const assert = require('node:assert/strict');

function createExperiment(root) {
  const B = require(path.resolve(root, 'campaign/core.cjs'));
  const A = require(path.resolve(root, 'battle/core.cjs'));
  const F = require(path.resolve(root, 'app/flow.cjs'));
  const field = require(path.resolve(root, 'battle/field.cjs'));

  return function play(seed, job, plan) {
    const name = 'Próba wsparcia';
    let game = F.open(B.create({name, seed}));
    const orders = [];
    const movesAllowed = plan.endsWith('_ruch');
    const allAttack = plan.startsWith('wszyscy');
    const firstTarget = plan.startsWith('pierwszy');
    let fresh=0, mayStep=0, reach=0, freeChoice=0;
    function apply(cmd) {
      assert(cmd && orders.length < 200, 'Brak rozkazu albo nieoczekiwany przebieg bitwy');
      const b = game.battle;
      orders.push({cmd, round:b?.round, targetHex:cmd.target && A.unit(b,cmd.target).at});
      game = F.transition(game,cmd);
      while (game.battle?.side === 'enemy') {
        game = F.transition(game, A.choose(game.battle));
      }
    }
    apply({type:'hire',id:'ira'});
    apply({type:'accept',offerId:job});
    apply({type:'tick',hours:game.campaign.travel.duration});
    apply({type:'begin'});
    apply({type:'move',actor:'ira',to:'D3'});
    apply({type:'guard',actor:'ira'});
    while (game.battle) {
      const b = game.battle;
      const actor = A.actors(b)[0];
      const options = A.legal(b).filter(c => c.actor === actor.id);
      const guards = options.find(c => c.type === 'guard');
      const moves = options.filter(c => c.type === 'move');
      if (b.round>1 && !b.active) {
        fresh++;
        if (moves.length) mayStep++;
        if (options.some(c=>c.type==='attack')) reach++;
        if (options.filter(c=>c.type==='attack').length>1) freeChoice++;
      }
      if (!allAttack && actor.id === 'ira') { apply(guards); continue; }
      // W każdym wariancie pomocnicy zaczynają od tego samego ustawienia.
      let choice;
      if (!b.active && b.round === 1) {
        choice = moves.find(c => c.to === (actor.id === 'lena' ? 'C4' : 'C5'));
      }
      if (!choice && plan !== 'oslona') {
        const durability = c => {
          const u = A.unit(b,c.target);
          return u.hp + u.equipment.durability;
        };
        choice = options.filter(c => c.type === 'attack')
          .sort((x,y) => firstTarget ? 0 : durability(x)-durability(y))[0];
        if (!choice && !b.active && b.round>1 && movesAllowed) {
          const enemy = field.opposed(b,actor);
          const distance = c => field.dist('D3',c.to);
          choice = moves.filter(c => enemy.some(t => field.reach(actor,c.to,t.at)))
            .sort((x,y) => distance(x)-distance(y))[0];
        }
      }
      apply(choice || guards);
    }
    const after = orders.filter(o=>o.round>1 && o.cmd.type==='move');
    assert(movesAllowed || !after.length);
    const state = game.campaign;
    const r = state.completed.at(-1);
    assert.equal(r.offerId,job);
    assert.equal(r.progress.total,3);
    const count = t => orders.filter(o => o.cmd.type === t).length;
    const units = r.units;
    const row = {
      ziarno:seed, kontrakt:job, plan, grupy:r.progress.done, pelny:Number(r.outcome === 'win'),
      bez_zgonu:Number(units.every(u => !u.dead)), zgony:units.filter(u => u.dead).length,
      utrata_zdrowia:units.reduce((s,u) => s+u.beforeHp-u.hp,0),
      utrata_pancerza:units.reduce((s,u) => s+u.beforeArmor-u.armorLeft,0),
      wyplata:r.payout+r.punctual, ruch:count('move'), oslona:count('guard'), atak:count('attack'), ruch_po_otwarciu:after.length, aktywacje_po_otwarciu:fresh, zwykly_ruch_dostepny:mayStep, atak_mozliwy:reach, wiele_celow:freeChoice
    };
    return {row,orders,state,name};
  };
}

if (require.main === module) {
  const play = createExperiment(process.argv[2] || '.');
  let header = true;
  for (const job of ['first-ford','southern-ford']) {
    for (const plan of ['oslona','wsparcie_stoj','wsparcie_ruch','wszyscy_stoj','wszyscy_ruch','pierwszy_stoj','pierwszy_ruch']) {
      for (let seed=1;seed<=100;seed++) {
        const {row} = play(seed,job,plan);
        if (header) { console.log(Object.keys(row).join(',')); header = false; }
        console.log(Object.values(row).join(','));
      }
    }
  }
}
module.exports = createExperiment;
