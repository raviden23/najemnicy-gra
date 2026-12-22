'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync,readFileSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const kadry=require('../tools/kadry-przeprawy.cjs');
const {loadG4,startFord}=require('../tools/przeprawa-runtime.cjs');
const {createSession}=require('../tools/cli.cjs');
const m=require('../tools/widocznosc-przeprawy.cjs');

const root=resolve(__dirname,'..'),load=loadG4();
const built=()=>execFileSync(process.execPath,['warianty/g4/testy/uruchom.cjs','build'],{cwd:root,encoding:'utf8'});
let exact;
async function isolated(t){
  const where=mkdtempSync(join(tmpdir(),'najemnicy-widocznosc-test-'));
  t.after(()=>rmSync(where,{recursive:true,force:true}));
  return where;
}
async function origHTML(t){
  // The normal builder verifies its manifest. Tests change only copies.
  if(!exact){
    built();
    exact=readFileSync(join(root,'dist','Najemnicy-Pierwsza-przeprawa.html'),'utf8');
  }
  const temp=await isolated(t),file=join(temp,'G4.html');
  writeFileSync(file,exact);
  return file;
}
async function cssVariant(t,css){
  const file=await origHTML(t);
  assert(exact.includes('</head>'));
  writeFileSync(file,exact.replace('</head>','<style>'+css+'</style></head>'));
  return file;
}
async function textVariant(t,word,key='strike'){
  const where=await isolated(t),dir=join(where,'zlozone'),dest=join(where,'G4.html');
  execFileSync('python3',['warianty/g4/zloz-zrodla.py','--out',dir],{cwd:root});
  const path=join(dir,'battle','pl.json'),s=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(typeof s[key],'string');
  s[key]+=' '+word;
  writeFileSync(path,JSON.stringify(s,null,2)+'\n');
  execFileSync(process.execPath,[join(dir,'tools','build-solo.cjs'),dest],{cwd:root});
  const l=createRequire(join(dir,'tools','entry.cjs'));
  return {filename:dest,load:l,cliCreate:o=>createSession(startFord(l,o),l,true)};
}
const shortlist=(file,limit=11)=>m.measure({filename:file,scenarios:[m.calibration],limit});
const linesFor=r=>{
  const digest=m.compute(r,null).wordsSeen;
  const base={words:digest,commit:'0123456789012345678901234567890123456789'};
  return m.lines(m.compute(r,base),base);
};
const probe=x=>x.choices.find(r=>r.probe&&r.kind==='dziala');
const five=xs=>xs.filter(s=>s.startsWith('OCHRONA WIDOCZNA:'))[0];

test('(a) legalne trzy próby na ziarnie 36 mają count, próg i bonus zgodne z niezależnym forecast',()=>{
  const impact=load('../battle/impact.cjs'),A=load('../battle/core.cjs');
  const path=m.nativeTrace(load,m.calibration,{prefix:true});
  const rows=[...path.states.flatMap(x=>x.probes),...path.finalProbes];
  assert.equal(rows.length,3);
  for(const [i,p] of m.calibration.probes.entries()){
    const got=rows[i],b=path.states.find(x=>x.b.step===p.after)?.b??path.final;
    const a=A.unit(b,got.actorId),v=b.units.find(x=>x.at===p.at&&x.name===p.target);
    const {count,odds}=impact.forecast(a,v,b);
    assert.deepEqual([got.kind,got.count,got.eligible,got.bonus],[p.kind,count,odds.eligible,odds.bonus]);
    assert.deepEqual([count,odds.eligible,odds.bonus],[p.count,p.eligible,p.bonus]);
  }
  assert.equal(rows[1].resetReason,'zmiana celu');assert.equal(rows[2].base,59);
});

test('(b) ukrycie .bt-safety wyłącza realny tekst przed rozkazem na ekranie, nie w CLI',{timeout:65000},async t=>{
  const original=await origHTML(t),shrouded=await cssVariant(t,'.bt-safety{display:none!important}');
  const one=await shortlist(original),two=await shortlist(shrouded);
  assert.equal(one.choices.length,two.choices.length);
  assert.equal(probe(one).visible,true);assert.equal(probe(two).visible,false);
  assert.equal(probe(one).visibleCLI,true);assert.equal(probe(two).visibleCLI,true);
  assert.deepEqual(one.choices.map(r=>r.visibleCLI),two.choices.map(r=>r.visibleCLI));
  console.log('czułość b: X '+one.choices.filter(r=>r.visible).length+' → '+two.choices.filter(r=>r.visible).length+
    '; Z '+one.choices.filter(r=>r.visibleCLI).length+' → '+two.choices.filter(r=>r.visibleCLI).length);
});

let authentic;
const mainRun=async t=>{
  if(!authentic){
    const file=await origHTML(t);
    authentic=await m.measure({filename:file});
  }
  return authentic;
};
test('(c) dwa pełne odczyty dają identyczną linię ochrony i identyczne pięć linii',{timeout:170000},async t=>{
  const first=await mainRun(t),second=await m.measure({filename:await origHTML(t)});
  assert.equal(five(linesFor(first)),five(linesFor(second)));
  assert.deepEqual(linesFor(first),linesFor(second));
  assert.deepEqual(first.choices.map(({kind,round,step,count,eligible,bonus})=>({kind,round,step,count,eligible,bonus})),
    second.choices.map(({kind,round,step,count,eligible,bonus})=>({kind,round,step,count,eligible,bonus})));
});

test('(d) DOM liczy polskie słowa i liczby, nie atrybut title, pozaoknie, styl ani nieotwarty dymek',{timeout:30000},async t=>{
  const tmp=await isolated(t),path=join(tmp,'fixture.html');
  writeFileSync(path,`<!doctype html><meta charset="utf-8"><main data-solo-scene="title">
    <p id="known" title="Tego tekstu nie liczymy">Jawne: 12 słów i 5 prób.</p>
    <p style="display:none">Pierwsze ukryte</p>
    <p style="visibility:hidden">Drugie ukryte</p>
    <p style="opacity:0">Trzecie ukryte</p>
    <p style="position:absolute;left:1605px">Poza oknem</p>
    <style>#known:not(:hover)+#tip{display:none}</style>
    `.replace('<p style="display:none">','<p id="tip">Widać po najechaniu.</p><p style="display:none">')+'</main>');
  await kadry.inChrome(path,1600,900,async api=>{
    const start=await api.eval(m.browserText,[{}]);
    assert.deepEqual(start.items.flatMap(i=>i.tokens),['Jawne','12','słów','i','5','prób']);
    await api.hover(await kadry.point(api,{selector:'#known'},'Jawny wiersz'));
    const later=await api.eval(m.browserText,[{}]);
    assert.deepEqual(m.arrivals(start.items.flatMap(i=>i.tokens),later.items.flatMap(i=>i.tokens)),['Widać','po','najechaniu']);
  });
});

test('(e) dopisane do klucza słowo pojawia się w nowych słowach i zwiększa dokładnie aktywne stany o jeden',{timeout:65000},async t=>{
  const word='próbnikwidoku';
  const normal=await shortlist(await origHTML(t)),mutated=await textVariant(t,word,'safetyOne');
  const changed=await m.measure({...mutated,scenarios:[m.calibration],limit:11});
  assert.deepEqual(normal.frames.map(r=>r.id),changed.frames.map(r=>r.id));
  let witnessed=0;
  for(const [i,r] of changed.frames.entries()){
    const delta=m.arrivals(normal.frames[i].tokens,r.tokens);
    const hasTemplate=normal.frames[i].longest.some(x=>x.keys.some(k=>k.key==='safetyOne'));
    assert.equal(r.words-normal.frames[i].words,hasTemplate?1:0,r.id);
    if(hasTemplate){assert.deepEqual(delta,[word]);witnessed++;}
  }
  assert.equal(witnessed,1,'Oczekiwany świadek Lena → Płotka R2/k10.');
  assert.deepEqual(m.compareWords(normal.frames.flatMap(r=>r.tokens),changed.frames.flatMap(r=>r.tokens)).added,[word]);
  console.log('czułość e: słowo '+word+' w '+witnessed+' stanach; każdy +1');
});

test('(f) ten sam klucz z „naciska” zwiększa ZAKAZANE w Chrome i w publicznym trybie tekstowym',{timeout:65000},async t=>{
  const one=await shortlist(await origHTML(t),6);
  const two=await m.measure({...await textVariant(t,'naciska'),scenarios:[m.calibration],limit:6});
  const screen=raw=>m.hitCounts(raw.frames.flatMap(r=>r.tokens)).counts.naciska;
  const cli=raw=>m.hitCounts(raw.cliTexts).counts.naciska;
  assert(screen(two)>screen(one));assert(cli(two)>cli(one));
  console.log('czułość f: ekran '+screen(one)+' → '+screen(two)+'; CLI '+cli(one)+' → '+cli(two));
});

test('(g) ukryty licznik zeruje cel; przesunięta przyczyna nie zalicza się nawet przy obecnym w DOM tekście',{timeout:125000},async t=>{
  const main=await mainRun(t);
  const file=await cssVariant(t,'[data-g4-progress]{visibility:hidden!important} [data-g4-end-cause]{transform:translateY(3000px)!important}');
  const two=await m.measure({filename:file,scenarios:kadry.readScenario().scenarios});
  const rows=main.frames.filter(x=>x.kind==='plansza'&&!x.id.startsWith('ochrona/'));
  assert(rows.some(x=>x.goal));assert(two.frames.every(x=>!x.goal));
  const exits=raw=>raw.frames.filter(r=>['win','loss'].includes(r.kind)&&r.ending).length;
  assert.equal(exits(main),2);assert.equal(exits(two),0);
  console.log('czułość g: cel '+rows.filter(x=>x.goal).length+' → 0; przyczyna '+exits(main)+' → '+exits(two));
});
