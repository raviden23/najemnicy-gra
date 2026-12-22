'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const test=require('node:test');
const {loadG4}=require('../tools/przeprawa-runtime.cjs');
const {inChrome,clippedText,begin,readScenario}=require('../tools/kadry-przeprawy.cjs');
const {browser,elementCases,elementCompare}=require('../tools/zgodnosc-przeprawy.cjs');

const chrome=!!process.env.CHROMIUM||['/usr/bin/google-chrome','/opt/google/chrome/google-chrome','/usr/bin/chromium']
  .some(p=>fs.existsSync(p));
const enemyFields=['[data-hex="F3"]','[data-hex="F5"]'];
let observations;
function audit() {
  return observations??= (async()=>{
    const load=loadG4(), frames=elementCases(load).slice(0,1);
    const options={perElement:true,only:enemyFields};
    const before=await browser(load,frames,options);
    const positive=elementCompare(frames,before);
    assert.equal(positive.length,2);
    return {load,frames,options,before,positive};
  })();
}

test('e: zamiana rzeczywistych opisów dwóch wrogów wykrywana per element', {skip:!chrome}, async()=>{
  const {frames,before,positive}=await audit();
  assert(positive.every(r=>r.descOk),'Oba rzeczywiste opisy są zgodne przed mutacją.');
  const answers=new Map(positive.map(r=>[r.ref,r.look.text]));
  assert.notEqual(answers.get('F3'),answers.get('F5'));
  // Zamieniamy tylko wyjścia odczytane z powtórki CLI, nie dziennik gry.
  const copy=elementCompare(frames,before,{replaceDescription:r=>answers.get(r.ref==='F3'?'F5':'F3')});
  assert.equal(copy.filter(r=>r.descOk).length,0,'Zgodność opisów: 2 → 0.');
});

test('f: klik, który nie otworzy karty w tymczasowym widoku, obniża zgodność', {skip:!chrome}, async t=>{
  const {frames,load,options,positive}=await audit();
  const good=positive.find(r=>r.ref==='F3');
  assert(good?.clickOk&&good.screen.changed&&good.click.changed,'Przed próbą klik otwiera tę samą kartę.');
  const modified=await browser(load,frames,{...options,omitClick:enemyFields[0]});
  const copy=elementCompare(frames,modified);
  assert.equal(copy.find(r=>r.ref==='F3').screen.changed,false);
  assert.equal(copy.find(r=>r.ref==='F3').clickOk,false);
  assert.equal(copy.filter(r=>r.clickOk).length,positive.filter(r=>r.clickOk).length-1);
  t.diagnostic('Kliknięcia: '+positive.filter(r=>r.clickOk).length+' → '+copy.filter(r=>r.clickOk).length);
});

test('g: obniżenie paska celu tylko w kopii HTML zwiększa UCIĘTE dla 1152×648', {skip:!chrome}, async t=>{
  const tmp=fs.mkdtempSync(join(tmpdir(),'najemnicy-kadry-css-'));
  try{
    const normal=join(tmp,'budowa.html'), bad=join(tmp,'nizszy-pasek.html');
    loadG4()('../tools/build-solo.cjs').build(normal);
    const html=fs.readFileSync(normal,'utf8');
    assert.equal(html.split('</head>').length,2);
    fs.writeFileSync(bad,html.replace('</head>','<style>[data-g4-goal]{height:7px!important;overflow:hidden!important}</style></head>'));
    const check=path=>inChrome(path,1152,648,async api=>{
      await begin(api,readScenario());
      return {items:await api.eval(clippedText), goal:await api.eval(()=>document.querySelector('[data-g4-goal]').textContent)};
    });
    const baseline=await check(normal), modified=await check(bad);
    assert.equal(baseline.goal,modified.goal);
    const prefix=modified.goal.trim().split(' ').slice(0,12).join(' ');
    assert(!baseline.items.some(x=>x.text===prefix),'Pasek celu nie może już być ucięty w tej bramce.');
    assert(modified.items.some(x=>x.text===prefix),'Znaleziono konkretnie ucięty pasek celu.');
    assert(modified.items.length>baseline.items.length,'UCIĘTE musi wzrosnąć.');
    t.diagnostic('1152×648, UCIĘTE: '+baseline.items.length+' → '+modified.items.length);
    assert.equal(fs.readFileSync(normal,'utf8'),html);
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true});
  }
});
