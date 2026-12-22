'use strict';

const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {tmpdir} = require('node:os');
const {join, resolve} = require('node:path');
const repo = resolve(__dirname, '..');
const builder = join(repo, 'warianty', 'g4', 'zloz-zrodla.py');

let g4Require;
function loadG4() {
  if (g4Require) return g4Require;
  const temp = fs.mkdtempSync(join(tmpdir(), 'najemnicy-g4-cli-'));
  const assembled = join(temp, 'zrodla');
  const cleanup = () => fs.rmSync(temp, {recursive: true, force: true});
  try {
    // Reuse the official assembler with the current checkout and its manifest.
    // Do not load either published HTML or the historical research's sources.
    const options = {cwd: repo, encoding: 'utf8', windowsHide: true, timeout: 30000};
    const args = [builder, '--out', assembled];
    let child = spawnSync('python3', args, options);
    if (child.error?.code === 'ENOENT' && process.platform === 'win32') {
      child = spawnSync('py', ['-3', ...args], options);
    }
    if (child.error?.code === 'ENOENT') throw Error('Do złożenia G4 jest potrzebny Python 3 (python3 lub Windows: py -3).');
    if (child.error) throw child.error;
    if (child.status !== 0) {
      const first = (child.stderr || child.stdout || '').trim();
      throw Error('Nie udało się złożyć bieżącego G4: ' + (first || child.signal || child.status));
    }
    const load = createRequire(join(assembled, 'tools', 'entry.cjs'));
    load('../battle/core.cjs');
    process.once('exit', cleanup);
    g4Require = load;
    return load;
  } catch (error) {
    cleanup();
    throw error;
  }
}

function startFord(load, {seed, name, recruit = 'ira', hourly = false}) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    throw Error('Ziarno: 0–4294967295.');
  }
  const B = load('../campaign/core.cjs'), F = load('../app/flow.cjs');
  let game = F.open(B.create({name, seed, homeMode: 'mobile', stewardship: true, settlement: 'crew'}));
  const send = command => { game = F.transition(game, command); };
  send({type: 'hire', id: recruit});
  send({type: 'accept', offerId: 'first-ford'});
  if (hourly) {
    // B4N used the campaign's normal hourly clock between these two screens.
    while (game.campaign.travel) {
      if (game.campaign.paused || game.campaign.hour >= 24) throw Error('Nieplanowany postój przed brodem.');
      send({type: 'tick', hours: 1});
    }
  } else {
    // Same prepared start as the standalone HTML (app/solo.cjs).
    send({type: 'tick', hours: 6});
  }
  send({type: 'begin'});
  const b = game.battle;
  if (b?.offerId !== 'first-ford' || !b.convoy?.moving || b.round !== 1 || b.step !== 0 ||
      b.progress.total !== 3 || game.campaign.hour !== 6) throw Error('Nieprawidłowy start G4.');
  return game;
}

module.exports = {loadG4, startFord};
