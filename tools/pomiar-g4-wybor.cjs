'use strict';

// The choice belongs to one activation and one reachable position. Consult
// only native legal commands and the public family preview. Never simulate a
// hit or an enemy reply. The counterfactual move and guard cannot roll dice.
function choiceWitness({A, C}, b, actor) {
  if (!b.convoy || b.outcome || b.side !== 'player') return null;
  const legal = A.legal(b).filter(x => x.actor === actor);
  const positions = [null, ...legal.filter(x => ['move', 'return', 'pasteMove'].includes(x.type))];
  for (const move of positions) {
    const at = move ? A.dispatch(b, move) : b;
    if (at.round !== b.round || at.side !== 'player' || at.outcome) continue;
    const here = A.legal(at).filter(x => x.actor === actor);
    const strike = here.find(x => x.type === 'attack');
    const guard = here.find(x => x.type === 'guard');
    if (!strike || !guard) continue;
    const before = new Map(C.preview(at).map(g => [g.no, g.choices.find(x => !x.reason)?.at ?? null]));
    const next = A.dispatch(at, guard);
    const after = next.round === at.round && !next.outcome
      ? new Map(C.preview(next).map(g => [g.no, g.choices.find(x => !x.reason)?.at ?? null]))
      // End-of-round events reflect exactly this round, even if settlement
      // then advances several more rounds in the no-opposition projection.
      : new Map(next.feed.filter(e => e.round === at.round && ['familyStep','familyCross','familyWait'].includes(e.type))
        .map(e => [e.no, e.to ?? null]));
    const changed = [...before].filter(([no, prev]) => after.has(no) && after.get(no) !== prev)
      .map(([no, prev]) => ({no, prev, next: after.get(no)}));
    if (changed.length) return {actor, move, at: A.unit(at, actor).at, strike, guard, changed};
  }
  return null;
}

function measureChoice(rules, state, view) {
  return choiceWitness(rules, state, view.actor.id) !== null;
}

module.exports = {choiceWitness, measureChoice};
