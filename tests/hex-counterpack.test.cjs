'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const {build,buildRelease}=require('../tools/build-hex.cjs');
const scene=require('../app/hex-scene.cjs');
const {scenario:chosen}={scenario:require('../app/hex-scene-riders.cjs')};

function config(html) {
  const match=html.match(/\.boot\((\{[^{}]*\})\);<\/script><\/body><\/html>\s*$/);
  assert.ok(match,'Nie znaleziono wejścia boot w pliku standalone.');
  return JSON.parse(match[1]);
}

function runStandalone(html) {
  const script=html.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(script,'Oczekiwany samodzielny skrypt bez importu po sieci.');
  const node=tag=>({tag,children:[],style:{},dataset:{},textContent:'',
    append(el){this.children.push(el);},replaceChildren(){this.children=[];},
    setAttribute(){},addEventListener(){},querySelector(){return null;}});
  const root=node('main');
  const document={getElementById:id=>{assert.equal(id,'gra');return root;},createElement:node};
  vm.runInNewContext(script[1],{document},{timeout:2000});
  const all=el=>[el,...el.children.flatMap(all)];
  const rendered=all(root);
  return {heading:rendered.find(x=>x.tag==='h1')?.textContent,lines:rendered.map(x=>x.textContent).join('\n')};
}

test('Główny standalone uruchamia bitwę z magami; wcześniejsze pliki są kopiami bajt w bajt',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-morale-'));
  try{
    const shared=fs.readFileSync(build(path.join(dir,'shared.html')),'utf8');
    const split=fs.readFileSync(build(path.join(dir,'split.html'),'split'));
    const counter=fs.readFileSync(build(path.join(dir,'counter.html'),'shared',{counterattack:true}));
    const archive=name=>fs.readFileSync(path.join(__dirname,'../wydanie/alternatywy',name));
    assert.deepEqual(split,archive('Najemnicy-Osobne-PA.html'));
    assert.deepEqual(counter,archive('Najemnicy-Kontratak.html'));
    assert.deepEqual(config(shared),{pool:'shared',legacy:false,counterattack:false,mockup:true});
    assert.deepEqual(config(split.toString()),{pool:'split'});
    assert.deepEqual(config(counter.toString()),{pool:'shared',legacy:false,counterattack:true});
    assert.ok(shared.includes('<title>Najemnicy · '+chosen.name+'</title>'));
    const normal=runStandalone(shared), separate=runStandalone(split.toString()),oldCounter=runStandalone(counter.toString());
    assert.equal(normal.heading,chosen.name);
    assert.match(normal.lines,/Maja · Mana: 5\/5/);
    assert.match(normal.lines,/Morale:/);
    assert.match(normal.lines,/Rozkazy oddziałów wroga/);
    assert.doesNotMatch(normal.lines,/Kontrataki włączone/);
    assert.equal(separate.heading,scene.name);
    assert.equal(oldCounter.heading,scene.formationsScene.name);
    assert.match(oldCounter.lines,/Kontrataki włączone/);
    assert.doesNotMatch(separate.lines+'\n'+oldCounter.lines,/Rozkazy oddziałów wroga/);
    assert.throws(()=>build(path.join(dir,'niedozwolony.html'),'split',{counterattack:true}),/odrębną|osobną/);
    assert.throws(()=>build(path.join(dir,'niedozwolony.html'),'shared',{legacy:true,counterattack:true}),/odrębną|osobną/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Archiwum #102 zachowuje dokładny wydany plik i startuje bez magii',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-archiwum-102-'));
  try{
    const target=path.join(dir,'Najemnicy-Dwie-Choragwie.html');
    const original=fs.readFileSync(path.join(__dirname,'../wydanie/alternatywy/Najemnicy-Dwie-Choragwie.html'));
    const built=fs.readFileSync(build(target,'shared',{moraleArchive:true}));
    assert.deepEqual(built,original);
    assert.equal(createHash('sha256').update(built).digest('hex'),'9aee5a235f6c8c8c06817723800c00b30373dbe8e5f0986375414cb9b0457c72');
    const archived=runStandalone(built.toString());
    assert.equal(archived.heading,'Dwie chorągwie');
    assert.match(archived.lines,/Morale: 100/);
    assert.match(archived.lines,/Rozkazy oddziałów wroga/);
    assert.doesNotMatch(archived.lines,/Kontrataki włączone|\bmany\b|Przygotuj:|Rzuć:/);
    assert.throws(()=>build(target,'split',{moraleArchive:true}),/osobną/);
    assert.throws(()=>build(target,'shared',{moraleArchive:true,counterattack:true}),/osobną/);
    assert.throws(()=>build(target,'shared',{moraleArchive:true,legacy:true}),/osobną/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Kładka ma własne wyjście i uruchamia swój zamrożony wariant',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-kladka-'));
  try{
    const built=fs.readFileSync(build(path.join(dir,'Najemnicy-Kladka.html'),'shared',{bridgeArchive:true}));
    assert.deepEqual(built,fs.readFileSync(path.join(__dirname,'../wydanie/alternatywy/Najemnicy-Kladka.html')));
    assert.equal(config(built.toString()).variant,'bridge');
    assert.match(runStandalone(built.toString()).heading,/Kładka/);
    assert.throws(()=>build(path.join(dir,'bledny.html'),'split',{bridgeArchive:true}),/osobną/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Domyślna dystrybucja: główne Jeźdźcy i niezmienione archiwum Kładki',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-110-dystrybucja-'));
 try{
  const [main,alt]=buildRelease(dir);
  assert.deepEqual(fs.readdirSync(dir).sort(),['Najemnicy.html','alternatywy']);
  assert.deepEqual(fs.readdirSync(path.join(dir,'alternatywy')),['Najemnicy-Kladka.html']);
  assert.equal(runStandalone(fs.readFileSync(main,'utf8')).heading,chosen.name);
  assert.equal(config(fs.readFileSync(alt,'utf8')).variant,'bridge');
  assert.match(runStandalone(fs.readFileSync(alt,'utf8')).heading,/Kładka/);
  const explicit=build(path.join(dir,'jawny-dev.html'),'shared',{variant:'embers'});
  assert.equal(config(fs.readFileSync(explicit,'utf8')).variant,'embers');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
