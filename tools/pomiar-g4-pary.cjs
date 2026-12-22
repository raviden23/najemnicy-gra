'use strict';
// G4-R: match the starting board and ordinal native dice in different policy
// arms. Never match attack identity, and never force a result or skip a strike.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {resolve} = require('node:path');
const vm = require('node:vm');
const {isDeepStrictEqual} = require('node:util');
const {performance} = require('node:perf_hooks');
const {loadG4} = require('./przeprawa-runtime.cjs');
const {draws} = require('./pomiar-g4-los.cjs');
const adapter = require('./pomiar-g4-pary-adapter.cjs');
const protocol = require('./pomiar-g4-pary.protokol.json');
const worlds = require('./pomiar-g4-ziarna.json');
const official = Object.freeze([...adapter.arms, 'REAKCJA', 'W', 'R+']);
const basePairs = Object.freeze([
  ['K-T', 'P4'], ['K-T', 'REAKCJA'], ['K-T', 'N-S'], ['K-T', 'P'], ['REAKCJA', 'P4'], ['W','P4'], ['W','REAKCJA'], ['W','R+'], ['R+','P4']
]);
const hash = data => createHash('sha256').update(data).digest('hex');
const root = resolve(__dirname, '..');
const sourcePaths = Object.freeze([
  'tools/pomiar-g4-pary.cjs', 'tools/pomiar-g4-pary-adapter.cjs',
  'tools/pomiar-g4-pary.protokol.json', 'tools/pomiar-g4-pary-polityki.cjs', 'tools/pomiar-g4-ziarna.json',
  'tools/pomiar-g4-los.cjs', 'tools/przeprawa-runtime.cjs',
  'tools/pomiar-g4.cjs', 'tools/pomiar-g4-decyzje.cjs',
  'tools/gracz-szukajacy.cjs', 'tools/pomiar-g4-zagrozenie.cjs',
  'badania/g4/odtworz/B4N/naive.cjs', 'badania/g4/odtworz/B4N/policy.cjs',
  'warianty/g4/zloz-zrodla.py', 'warianty/g4/ZRODLA.json'
]);
const builtInVersion = Object.freeze({
  'K-T': 'B4N-K-T', 'P4': 'plan4', 'N-S': 'B4N-N-S', 'P': 'B4N-P',
  'REAKCJA': 'zawsze-najpierw-reaguj/1', 'W':'g4r-public/2-W-Rplus', 'R+':'g4r-public/2-W-Rplus'
});
const planRegex = /^[a-zA-Z0-9_.-]{1,48}$/;
const shaRegex = /^[a-f0-9]{64}$/;

function external(input, {sha256} = {}) {
  const raw=Buffer.isBuffer(input)?input:Buffer.from(input,'utf8');
  const actual = hash(raw);
  if (sha256 !== undefined) {
    assert(shaRegex.test(sha256), 'Oczekiwano pełnego SHA-256 planu.');
    assert.equal(actual, sha256, 'Plik polityki ma inny SHA-256.');
  }
  assert(raw.length <= 65536, 'Plan przekracza 64 KiB.');
  const source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw);
  // Project-owned, reviewed strategies only. vm limits ambient capabilities
  // and makes data copies, but is not a sandbox for arbitrary untrusted JS.
  const program = new vm.Script(
    '"use strict"; var module={exports:{}}; var exports=module.exports;\n' +
    'Object.defineProperty(Math,"random",{value:undefined,writable:false,configurable:false});\n' +
    'globalThis.Date=undefined;globalThis.WebAssembly=undefined;\n' + source,
    {filename: 'polityka-g4r.cjs'}
  );
  function start() {
    const context = vm.createContext(Object.create(null), {
      codeGeneration: {strings:false, wasm:false}, microtaskMode:'afterEvaluate'
    });
    program.runInContext(context, {timeout:100});
    const describe = new vm.Script(
      'JSON.stringify({name:module.exports.name,version:module.exports.version,' +
      'api:module.exports.api,choose:typeof module.exports.choose==="function",' +
      'decide:typeof module.exports.decide==="function"})'
    );
    return {context, metadata: JSON.parse(describe.runInContext(context, {timeout:100}))};
  }
  const {metadata} = start();
  assert(typeof metadata.name==='string' && planRegex.test(metadata.name) && !official.includes(metadata.name) && !Object.hasOwn(Object.prototype,metadata.name),
    'Plan musi mieć własną nazwę (1–48 znaków ASCII), inną niż ramiona stałe.');
  assert(metadata.choose !== metadata.decide, 'Plan ma eksportować dokładnie jedną funkcję choose albo decide.');
  const method = metadata.choose ? 'choose' : 'decide';
  const form = metadata.choose ? 'single' : 'legacy';
  if (metadata.choose) {
    assert.equal(metadata.api, adapter.API, 'Plan wybierający jeden rozkaz musi zadeklarować aktualne API.');
    assert(typeof metadata.version==='string' && planRegex.test(metadata.version), 'Brak wersji planu.');
  } else if (metadata.version !== undefined) {
    assert(typeof metadata.version==='string' && planRegex.test(metadata.version), 'Niepoprawna wersja planu decide.');
  }
  const version = metadata.version ?? 'legacy-decide';
  const pick = new vm.Script('JSON.stringify(module.exports.' + method + '(JSON.parse(savedView)))');
  const reject = (value) => {
    assert.equal(typeof value, 'string', 'Plan nie zwrócił danych JSON (promise i nieokreślony wynik nie są rozkazami).');
    assert(Buffer.byteLength(value) <= 4096, 'Za duża odpowiedź planu.');
    return JSON.parse(value);
  };
  return {
    name: metadata.name, version, sha256: actual, form,
    make() {
      const {context, metadata: check} = start();
      assert.deepEqual(check, metadata, 'Metadane planu różnią się między startami.');
      return {
        form,
        decide(view) {
          context.savedView = JSON.stringify(view);
          try { return reject(pick.runInContext(context, {timeout:100})); }
          finally { delete context.savedView; }
        }
      };
    }
  };
}

// Exact binomial combinatorics in integers, rounded only for presentation.
function sign(left, right) {
  assert([left,right].every(x => Number.isSafeInteger(x) && x >= 0), 'Złe liczby niezgodnych par.');
  const n = left + right;
  assert(n <= 1023, 'Za wiele porównań do tego formatu wyniku.');
  if (!n) return {n:0, p:1};
  let choose=1n, sum=1n;
  for (let k=1; k<=Math.min(left,right); k++) {
    choose = choose * BigInt(n-k+1) / BigInt(k);
    sum += choose;
  }
  return {n, p: Math.min(1, Number(2n*sum) / 2**n)};
}
function verifySharedPrefix(a,b) {
  const common=Math.min(a.length,b.length);
  for(let i=0; i<common; i++) assert.equal(a[i],b[i],'Plany nie dostały tego samego rzutu nr '+(i+1)+'.');
  return common;
}
function pairSummary(rows,left,right) {
  assert(rows.length,'Brak kompletnych par.');
  const count={n:rows.length,both:0,leftOnly:0,rightOnly:0,neither:0};
  const byWorld = new Map(), byCrew = new Map();
  let sharedPrefix=0;
  const ids=new Set();
  for(const row of rows) {
    assert(!ids.has(row.id),'Powtórzona para: '+row.id);
    ids.add(row.id);
    const a = row.plans[left], b = row.plans[right];
    assert(typeof a?.win==='boolean' && typeof b?.win==='boolean','Brak jednego ramienia pary.');
    const key=a.win?(b.win?'both':'leftOnly'):(b.win?'rightOnly':'neither');
    count[key]++;
    sharedPrefix+=verifySharedPrefix(a.rollTrace,b.rollTrace);
    byWorld.set(row.seed,(byWorld.get(row.seed)??0)+Number(a.win)-Number(b.win));
    const crew=byCrew.get(row.crew)??{crew:row.crew,n:0,both:0,leftOnly:0,rightOnly:0,neither:0};
    crew.n++;crew[key]++;byCrew.set(row.crew,crew);
  }
  assert.equal(count.n,count.both+count.leftOnly+count.rightOnly+count.neither);
  const clusters=[...byWorld].map(([seed,net])=>({seed,net}));
  const plus=clusters.filter(x=>x.net>0).length, minus=clusters.filter(x=>x.net<0).length;
  return {left,right,...count,net:count.leftOnly-count.rightOnly,sign:sign(count.leftOnly,count.rightOnly),
    cluster:{n:clusters.length,plus,minus,tied:clusters.length-plus-minus,sign:sign(plus,minus)},
    clusters,crews:[...byCrew.values()],sharedPrefix};
}
function inputs(set) {
  assert(['testowe','holdout'].includes(set),'Nieznany zbiór wejściowy.');
  const hold=protocol.holdout.ziarna;
  // Old studies, including LOS, do not become a new holdout for G4-R.
  const seen=new Set([...worlds.testowe,...worlds.holdout]);
  assert(hold.length>=8 && hold.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff) &&
    new Set(hold).size===hold.length && hold.every(n=>!seen.has(n)), 'Zbiór G4-R nie jest rozłączny.');
  assert.deepEqual(hold,hold.map((_,i)=>Number.parseInt(hash('G4-R/49/holdout/world/'+(i+1)).slice(0,8),16)));
  return (set==='testowe'?worlds.testowe:hold).flatMap(seed=>Object.entries(worlds.sklady).
    map(([crew,order])=>({seed,crew,order:[...order]})));
}
function profile() {
  const files = sourcePaths.map(path=>({path,sha256:hash(fs.readFileSync(resolve(root,path)))}));
  return {schema:protocol.schema,api:adapter.API,sha256:hash(JSON.stringify(files)),files,
    manifest:files.find(f=>f.path==='warianty/g4/ZRODLA.json').sha256};
}
function describeOutcome(result) {
  const {win,groups,end,commands,rollTrace,enemyBlows,enemyHits,enemyDamage,armorDamage,knockdowns,roundsWithBlow,choices}=result;
  return {win,groups,deaths:end.units.filter(u=>u.dead).length,
    enemyBlows,enemyHits,enemyDamage,armorDamage,knockdowns,roundsWithBlow,commands,rollTrace,choices};
}
function summarizeArm(rows,arm) {
  const result={name:arm,n:rows.length,wins:0,groups:0,deaths:0,enemyBlows:0,
    enemyHits:0,enemyDamage:0,armorDamage:0,knockdowns:0,roundsWithBlow:0,
    stable:{wins:0,varied:0,losses:0}};
  const byStart = new Map();
  for (const row of rows) {
    const p=row.plans[arm];
    result.wins+=Number(p.win);
    for(const name of ['groups','deaths','enemyBlows','enemyHits','enemyDamage','armorDamage','knockdowns','roundsWithBlow']){
      result[name]+=p[name];
    }
    const id=row.seed+'/'+row.crew;
    const streak=byStart.get(id)??[];
    streak.push(p.win);byStart.set(id,streak);
  }
  for(const wins of byStart.values()) {
    assert.equal(wins.length,protocol.rzutowNaStart,'Niepełny licznik LOS.');
    result.stable[wins.every(Boolean)?'wins':wins.some(Boolean)?'varied':'losses']++;
  }
  return result;
}
function measure(load,{set='testowe',candidate=null,starts=inputs(set),authorization}={}) {
  if(set==='holdout'){
    holdoutGate({...authorization,set},candidate);
    assert.deepEqual(starts,inputs('holdout'),'W odbiorze holdout nie można podmieniać startów.');
  }else{
    // The library API may shorten a diagnostic, never relabel a hidden or
    // modified start as test data. Validate before loading game rules.
    const allowed=inputs(set);
    assert(Array.isArray(starts)&&starts.length,'Brak testowych startów.');
    let prior=-1;
    for(const entry of starts){
      const index=allowed.findIndex(fixed=>isDeepStrictEqual(fixed,entry));
      assert(index>=0,'Start nie pochodzi z kanonicznych danych testowych.');
      assert(index>prior,'Powtórzony albo przestawiony kanoniczny start testowy.');
      prior=index;
    }
  }
  const e=adapter.engine(load), rows=[], arms=[...official,...(candidate?[candidate]:[])];
  for(const {seed,crew,order} of starts){
    const g=adapter.setup(load,e,seed,order), replacement=draws(e,seed,crew,protocol.rzutowNaStart);
    assert(!replacement.includes(g.battle.seed),'Zamienny strumień pokrywa się z rodzimym.');
    for(const [i,rolls] of replacement.entries()){
      const id=[seed,crew,i+1].join('/'), plans=Object.create(null);
      for(const arm of arms) plans[typeof arm==='string'?arm:arm.name]=describeOutcome(adapter.play(e,g,order,arm,{rolls,tag:id}));
      rows.push({id,seed,crew,stream:i+1,initialDiceSeed:rolls,plans});
    }
  }
  const planNames=arms.map(a=>typeof a==='string'?a:a.name);
  const pairs=[...basePairs,...(candidate?['K-T','P4','REAKCJA','N-S'].map(a=>[candidate.name,a]):[])];
  return {set,starts:starts.length,streams:protocol.rzutowNaStart,profile:profile(),
    plans:planNames.map(a=>({name:a,version:Object.hasOwn(builtInVersion,a)?builtInVersion[a]:candidate.version,
      ...(a===candidate?.name?{sha256:candidate.sha256}:{}),...summarizeArm(rows,a)})),
    pairs:pairs.map(([a,b])=>pairSummary(rows,a,b)), rows};
}
const fmt = p => p===0?'0':p<.0001?p.toExponential(5):p.toFixed(6);
function lines(result) {
  const plans=result.plans.map(p=>p.name+' '+p.wins+'/'+p.n+' (3/3, 0 poległych; grupy '+(p.groups/p.n).toFixed(2)+
    '; upadki '+p.knockdowns+'; ciosy w ludzi '+p.enemyBlows+'; stałe wygrane starty '+p.stable.wins+'/'+result.starts+')');
  const comparisons=result.pairs.map(p=>p.left+'–'+p.right+' '+[p.both,p.leftOnly,p.rightOnly,p.neither].join('/')+
    ' netto '+(p.net>0?'+':'')+p.net+', p='+fmt(p.sign.p)+' (n='+p.sign.n+'), p_z_ziaren='+fmt(p.cluster.sign.p)+
    ' ('+[p.cluster.plus,p.cluster.minus,p.cluster.tied].join('/')+')');
  return [
    'Plany: '+result.plans.map(p=>p.name+'@'+p.version+(p.sha256?'#'+p.sha256:'')).join(', '),
    'Natywne G4 z bieżącego checkoutu; SHA-256 manifestu '+result.profile.manifest+
      ', wejść i narzędzia '+result.profile.sha256+'.',
    'Plany w parach: '+result.set+'; '+result.starts+' startów × '+result.streams+' wspólne strumienie; '+plans.join('; ')+'.',
    'PARY: '+result.set+'; kolejno obaj / tylko pierwszy / tylko drugi / żaden; '+comparisons.join('; ')
  ];
}
function flags(argv){
  const opts={set:'testowe'},seen=new Set();
  for(let i=0;i<argv.length;i++){
    const name=argv[i];
    assert(!seen.has(name),'Powtórzony argument: '+name);
    seen.add(name);
    if(name==='--help')opts.help=true;
    else if(name==='--holdout')opts.set='holdout';
    else{
      assert(['--plan','--sha256','--json','--zatwierdzenie'].includes(name) && argv[i+1] && !argv[i+1].startsWith('--'),
        'Niepoprawny argument: '+name+'. Zobacz --help.');
      opts[name.slice(2)]=argv[++i];
    }
  }
  assert(!opts.sha256||opts.plan,'--sha256 wymaga --plan.');
  assert(!opts.zatwierdzenie||opts.set==='holdout','--zatwierdzenie dotyczy wyłącznie --holdout.');
  return opts;
}
function holdoutGate(opts,candidate){
  if(opts.set!=='holdout')return;
  const locked=protocol.planKandydat;
  assert(locked && typeof locked==='object','Holdout zamknięty: brak protokołu z polityką i progami utrwalonymi po #32.');
  assert(candidate && opts.sha256===locked.sha256 && candidate.sha256===locked.sha256 && candidate.name===locked.name &&
    candidate.version===locked.version, 'Holdout wymaga identycznej zamrożonej polityki i jawnego --sha256.');
  assert(opts.zatwierdzenie===locked.zatwierdzenie && /^[a-f0-9]{40}$/.test(locked.zatwierdzenie),
    'Holdout wymaga exact commitu odbioru po #32.');
}
function main(argv){
  const start=performance.now(), opts=flags(argv);
  if(opts.help){
    console.log('npm run pomiar:pary -- [--plan <plik.cjs> [--sha256 <hex>]] [--json <nowy plik>] [--holdout --zatwierdzenie <SHA>]');
    return;
  }
  const locked=protocol.planKandydat;
  const defaultPlan=locked&&!opts.plan&&opts.set==='testowe';
  const candidatePath=opts.plan??(defaultPlan?resolve(root,locked.path):null);
  const candidate=candidatePath?external(fs.readFileSync(resolve(candidatePath)),
    defaultPlan?{sha256:locked.sha256}:opts):null;
  if(defaultPlan)assert(candidate.name===locked.name&&candidate.version===locked.version,
    'Domyślny plan ma inną nazwę albo wersję niż zamrożony protokół.');
  holdoutGate(opts,candidate);
  const result=measure(loadG4(),{set:opts.set,candidate,authorization:{sha256:opts.sha256,zatwierdzenie:opts.zatwierdzenie}});
  if(opts.json)fs.writeFileSync(resolve(opts.json),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(lines(result).join('\n'));
  console.log('Czas pomiaru PARY: '+((performance.now()-start)/1000).toFixed(2)+' s.');
}
module.exports={external,sign,verifySharedPrefix,pairSummary,inputs,profile,measure,lines,flags,holdoutGate};
if(require.main===module){
  try{main(process.argv.slice(2));}
  catch(error){console.error('Błąd PARY: '+error.message);process.exitCode=1;}
}
