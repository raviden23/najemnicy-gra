'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {tmpdir} = require('node:os');
const {join, resolve} = require('node:path');
const seeds = require('./pomiar-g4-ziarna.json');
const {arms, sets, matrix} = require('./pomiar-g4-decyzje.cjs');

const repo = resolve(__dirname, '..');
const fixture = 'badania/g4/pomiar-decyzji/marsz-3cbb97fb.json';
const branch = 'g4-samodzielny-marsz';
const revision = '3cbb97fbd5e5f9e5f7cd131e434e0eb744d55451';
const manifestSHA256 = 'eccbb989339dab77d1ee97512f6ddccb68ce8318899cdecf75eaf406e48ebf66';
const assemblerSHA256 = 'c74cb600a77314af68ae22f7c5f1f8342b627a441be0aa96788a5a126f16b531';
const measurement = [
  'tools/pomiar-g4.cjs',
  'tools/pomiar-g4-decyzje.cjs',
  'tools/pomiar-g4-marsz.cjs',
  'tools/pomiar-g4-wybor.cjs',
  'tools/przeprawa-runtime.cjs',
  'tools/pomiar-g4-ziarna.json',
  'badania/g4/odtworz/B4N/naive.cjs',
  'badania/g4/odtworz/B4N/policy.cjs'
];
const sha = data => createHash('sha256').update(data).digest('hex');
const fileSHA = file => sha(fs.readFileSync(file));

function measurementSHA() {
  return Object.fromEntries(measurement.map(path => [path, fileSHA(join(repo, path))]));
}

function expectedKeys() {
  return sets.flatMap(set => seeds[set].flatMap(seed =>
    Object.keys(seeds.sklady).flatMap(crew => arms.map(plan => [set, seed, crew, plan].join('/')))));
}

function validate(data) {
  assert.equal(data.schema, 1, 'Nieznany format zapisu marszu.');
  assert.equal(data.branch, branch, 'Inna gałąź marszu.');
  assert.equal(data.revision, revision, 'Inny commit marszu.');
  assert.equal(data.manifestSHA256, manifestSHA256, 'Inny manifest wariantu marszu.');
  assert.equal(data.assemblerSHA256, assemblerSHA256, 'Inna wersja składania wariantu marszu.');
  assert.deepEqual(data.measurementSHA256, measurementSHA(),
    'Zapis marszu jest nieaktualny: zmieniło się narzędzie, plan, adapter lub ziarna.');
  assert.equal(data.resultsSHA256, sha(JSON.stringify(data.rows)), 'Zapis wyników marszu ma inną sumę.');
  assert.deepEqual(data.rows.map(r => [r.set, r.seed, r.crew, r.plan].join('/')), expectedKeys(),
    'Brak dokładnych, zgodnych par w zapisie marszu.');
  return data;
}

function archived() {
  return validate(JSON.parse(fs.readFileSync(join(repo, fixture), 'utf8')));
}

function assemble(path) {
  const checkout = resolve(path);
  const git = spawnSync('git', ['-C', checkout, 'rev-parse', '--show-toplevel'], {encoding: 'utf8', timeout: 10000});
  // A source export is also usable if the exact assembler and every source
  // listed in the sealed native manifest are verified, not guessed from a path.
  if (git.status === 0 && resolve(git.stdout.trim()) === checkout) {
    const ref = spawnSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], {encoding: 'utf8', timeout: 10000});
    assert.equal(ref.stdout.trim(), revision, 'Checkout marszu nie wskazuje na wymagany SHA.');
  }
  const variant = join(checkout, 'warianty', 'g4');
  const manifest = join(variant, 'ZRODLA.json'), builder = join(variant, 'zloz-zrodla.py');
  assert.equal(fileSHA(manifest), manifestSHA256, 'ZRODLA.json nie jest dokładnym manifestem marszu.');
  assert.equal(fileSHA(builder), assemblerSHA256, 'Skrypt składania nie należy do dokładnej wersji marszu.');
  const temp = fs.mkdtempSync(join(tmpdir(), 'najemnicy-g4-marsz-'));
  const out = join(temp, 'zrodla');
  const close = () => fs.rmSync(temp, {recursive: true, force: true});
  try {
    const options = {cwd: checkout, encoding: 'utf8', windowsHide: true, timeout: 30000};
    const args = [builder, '--out', out];
    let child = spawnSync('python3', args, options);
    if (child.error?.code === 'ENOENT' && process.platform === 'win32') child = spawnSync('py', ['-3', ...args], options);
    if (child.error) throw child.error;
    if (child.status !== 0) throw Error('Nie udało się złożyć marszu: ' + (child.stderr || child.stdout).trim());
    for (const entry of JSON.parse(fs.readFileSync(manifest, 'utf8')).files) {
      assert.equal(fileSHA(join(out, entry.file)), entry.sha256, 'Niezgodne złożone źródło: ' + entry.file);
    }
    return {load: createRequire(join(out, 'tools/entry.cjs')), close};
  } catch (error) {
    close();
    throw error;
  }
}

// Explicit maintainer capture. Never refresh the committed file implicitly.
function capture(path, engine, measureChoices) {
  const {load, close} = assemble(path);
  try {
    const rows = matrix({...engine, load}, {measureChoices});
    return validate({schema: 1, branch, revision, manifestSHA256, assemblerSHA256,
      measurementSHA256: measurementSHA(), resultsSHA256: sha(JSON.stringify(rows)), rows});
  } finally {
    close();
  }
}

function compareMarch(current, path, engine, measureChoices) {
  const data = archived();
  if (path) {
    const rerun = capture(path, engine, measureChoices);
    assert.deepEqual(rerun.rows, data.rows, 'Powtórka exact marszu nie zgadza się z zapisanym pomiarem.');
    return {rows: rerun.rows, live: true, revision};
  }
  assert.equal(current.length, data.rows.length);
  return {rows: data.rows, live: false, revision};
}

function lineMarch(current, march) {
  const tally = (xs, set, plan) => {
    const rows = xs.filter(r => r.set === set && r.plan === plan);
    return rows.filter(r => r.win).length + '/' + rows.length;
  };
  const pair = set => arms.map(plan => plan + ' ' + tally(current, set, plan) + '→' +
    tally(march.rows, set, plan)).join(', ') + ' (' + set + ')';
  return 'MARSZ: bez → z; ' + sets.map(pair).join('; ') + '; marsz ' + march.revision.slice(0, 8) +
    (march.live ? ' odtworzony teraz' : ' z zapisu 112 przebiegów, nie uruchomiony teraz');
}

module.exports = {assemble, capture, archived, validate, compareMarch, lineMarch};
