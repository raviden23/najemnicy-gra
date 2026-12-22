'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const {tmpdir} = require('node:os');
const {join, resolve} = require('node:path');
const test = require('node:test');

const root = resolve(__dirname, '..');
const fixture = 'badania/g4/pomiar-decyzji/marsz-3cbb97fb.json';
const caseName = 'zapis marszu sam w sobie jest kompletny, niezależnie od bieżącego runtime';
const hashFormat = /^[0-9a-f]{64}$/;
const sha = data => createHash('sha256').update(data).digest('hex');
const sets = new Map([['testowe', 8], ['holdout', 6]]);
const crews = ['K1', 'K3'];
const plans = ['K-T', 'N-S', 'P', 'P4'];

function archiveShape(data) {
  assert.equal(data.schema, 1, 'Nieznany format zapisu marszu.');
  assert.equal(data.branch, 'g4-samodzielny-marsz');
  assert.equal(data.revision, '3cbb97fbd5e5f9e5f7cd131e434e0eb744d55451');
  assert.match(data.manifestSHA256, hashFormat);
  assert.match(data.assemblerSHA256, hashFormat);
  const measured = Object.values(data.measurementSHA256);
  assert.equal(measured.length, 8);
  for (const value of measured) assert.match(value, hashFormat);
  assert.equal(data.resultsSHA256, sha(JSON.stringify(data.rows)), 'Zapis wyników marszu ma inną sumę.');
  assert.equal(data.rows.length, 112);
  const bySet = new Map([...sets.keys()].map(set => [set, new Map()]));
  const seen = new Set();
  const count = (value, limit = Number.MAX_SAFE_INTEGER) =>
    assert(Number.isSafeInteger(value) && value >= 0 && value <= limit, 'Nieprawidłowy licznik archiwum: ' + value);
  for (const row of data.rows) {
    const {set, seed, crew, plan, groups, win, outcome, fallen, leastHP, empty, familyMoves, choices} = row;
    assert(sets.has(set) && crews.includes(crew) && plans.includes(plan), 'Nieznana kombinacja archiwum.');
    count(seed, 0xffffffff);
    count(groups, 3);
    count(fallen, 3);
    for (const x of [leastHP, empty, familyMoves, choices.chosen, choices.forced]) count(x);
    assert(['win', 'partial', 'loss', 'retreat'].includes(outcome), 'Nieznany wynik archiwum.');
    assert.equal(win, groups === 3 && fallen === 0 && outcome === 'win');
    const seeds = bySet.get(set), pairs = seeds.get(seed) ?? new Set();
    const key = crew + '/' + plan;
    assert(!pairs.has(key), 'Powielona para: ' + set + '/' + seed + '/' + key);
    pairs.add(key);
    seeds.set(seed, pairs);
  }
  for (const [set, seeds] of bySet) {
    assert.equal(seeds.size, sets.get(set), 'Zła liczba ziaren: ' + set);
    for (const [seed, pairs] of seeds) {
      assert(!seen.has(seed), 'Ziarno się powtarza w obu zbiorach.');
      seen.add(seed);
      assert.equal(pairs.size, crews.length * plans.length, 'Niekompletne pary: ' + set + '/' + seed);
    }
  }
}
test(caseName, () => {
  // Ten test nie importuje planów ani nie otwiera żadnego bieżącego pliku
  // pomiaru. Przy opcji --marsz stary walidator nadal sprawdza osiem SHA.
  const archived = JSON.parse(fs.readFileSync(join(root, fixture), 'utf8'));
  archiveShape(archived);
  const mutated = structuredClone(archived);
  mutated.rows[0].groups = (mutated.rows[0].groups + 1) % 4;
  assert.throws(() => archiveShape(mutated), /Zapis wyników marszu ma inną sumę/);
  const repeated = structuredClone(archived);
  repeated.rows[1] = repeated.rows[0];
  repeated.resultsSHA256 = sha(JSON.stringify(repeated.rows));
  assert.throws(() => archiveShape(repeated), /Powielona para/);
});

test('jeden bajt runtime nie blokuje testu zapisu ani domyślnego pomiaru, jawny marsz odmawia', () => {
  const work = fs.mkdtempSync(join(tmpdir(), 'najemnicy-marsz-runtime-'));
  try {
    const sources = ['app', 'art', 'battle', 'campaign', 'platform', 'shared', 'tools', 'warianty', 'package.json',
      'badania/g4/odtworz/B4N', fixture, 'tests/g4-zapis-marszu.test.cjs'];
    for (const p of sources) {
      const destination = join(work, p);
      fs.mkdirSync(resolve(destination, '..'), {recursive: true});
      fs.cpSync(join(root, p), destination, {recursive: true});
    }
    const path = join(work, 'tools/przeprawa-runtime.cjs');
    const initial = fs.readFileSync(path), updated = Buffer.from(initial);
    const index = initial.indexOf(Buffer.from('\n'));
    assert(index >= 0, 'Brak końca pierwszej linii w module runtime.');
    updated[index] = 13; // LF → CR, jedna zmiana bajtu bez zmiany semantyki JS.
    fs.writeFileSync(path, updated);
    const env = {...process.env};
    delete env.NODE_TEST_CONTEXT;
    const params = {cwd: work, encoding: 'utf8', timeout: 45000, windowsHide: true, env};
    const shape = spawnSync(process.execPath, ['--test', '--test-name-pattern', caseName, 'tests/g4-zapis-marszu.test.cjs'], params);
    assert.equal(shape.status, 0, shape.stderr || shape.stdout || String(shape.error));
    assert.match(shape.stdout, /pass 1/);
    const npm = process.env.npm_execpath;
    const run = extra => spawnSync(npm ? process.execPath : (process.platform === 'win32' ? 'npm.cmd' : 'npm'),
      [...(npm ? [npm] : []), 'run', 'pomiar:g4', '--', ...extra],
      {...params, shell: !npm && process.platform === 'win32'});
    const normal = run([]);
    assert.equal(normal.status, 0, normal.stderr || String(normal.error));
    assert.match(normal.stdout, /^WYNIK:/m);
    assert.doesNotMatch(normal.stdout, /^MARSZ:/m);
    for (const options of [['--marsz'], ['--marsz-repo', work]]) {
      const explicit = run(options);
      assert.equal(explicit.status, 1, explicit.stderr || explicit.stdout || String(explicit.error));
      assert.match(explicit.stderr, /Zapis marszu jest nieaktualny/);
      assert.doesNotMatch(explicit.stdout, /^MARSZ:/m);
    }
    assert.deepEqual(fs.readFileSync(join(work, fixture)), fs.readFileSync(join(root, fixture)));
    assert.deepEqual(fs.readFileSync(join(root, 'tools/przeprawa-runtime.cjs')), initial);
  } finally {
    fs.rmSync(work, {recursive: true, force: true});
  }
});
