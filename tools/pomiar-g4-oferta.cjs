'use strict';

const {startFord} = require('./przeprawa-runtime.cjs');

function startOffer(load, options) {
  const {seed, name, recruit = 'ira', oferta = 'first-ford'} = options;
  if (oferta === 'first-ford') return startFord(load, options);
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error('Ziarno: 0–4294967295.');
  const contracts = load('../campaign/data/contracts.json');
  const job = contracts.find(x => x.id === oferta && x.missionId === 'ford');
  if (!job) throw Error('Nie ma oferty brodu „' + oferta + '” w campaign/data/contracts.json.');
  const B = load('../campaign/core.cjs'), F = load('../app/flow.cjs');
  let game = F.open(B.create({name, seed, homeMode: 'mobile', stewardship: true, settlement: 'crew'}));
  function send(command, rule) {
    try {
      game = F.transition(game, command);
    } catch (cause) {
      throw Error('Nie można uruchomić „' + oferta + '” w G4: ' + cause.message + ' (' + rule + ').', {cause});
    }
  }
  send({type: 'hire', id: recruit}, 'campaign/core.cjs: werbunek');
  send({type: 'accept', offerId: job.id}, 'campaign/core.cjs:922');
  while (game.campaign.travel) {
    const {hour, paused} = game.campaign;
    if (paused) throw Error('Nie można dotrzeć do oferty „' + oferta + '”: zegar drogi zatrzymał się (campaign/core.cjs:940).');
    send({type: 'tick', hours: 1}, 'campaign/core.cjs:940');
    if (game.campaign.hour <= hour) throw Error('Nie można dotrzeć do oferty „' + oferta + '”: brak postępu na drodze (campaign/core.cjs:940).');
  }
  send({type: 'begin'}, 'campaign/core.cjs:440');
  const b = game.battle;
  if (b?.offerId !== job.id || b.missionId !== 'ford' || b.round !== 1 || b.step !== 0 ||
      b.progress.total !== job.total) throw Error('Nieprawidłowy stan początkowy oferty „' + oferta + '” (app/flow.cjs:58).');
  if (!b.convoy?.moving) {
    throw Error('Oferta „' + oferta + '” rozpoczyna bród klasyczny, nie G4 z ruchomymi rodzinami. ' +
      'G4 włącza ruchome rodziny tylko dla first-ford z raiders (warianty/g4/nadpisania/battle/core.cjs:71).');
  }
  return game;
}

module.exports = {startOffer};
