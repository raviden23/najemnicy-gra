'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const core=require('../app/przy-mnie.cjs');
const entry=require('../tools/przeprawa.cjs');
test('historyczne mała i średnia mają jawne wejścia; domyślny CLI jest heksowy',()=>{
 const cli=path.resolve(__dirname,'../tools/przeprawa.cjs');
 const start=args=>{const r=spawnSync(process.execPath,[cli,'--seed','36',...args],{input:'999999\nstan\nwyjdź\n',encoding:'utf8'});assert.equal(r.status,0);assert.match(r.stderr,/To nie jest dostępny rozkaz/);return r.stdout};
 assert.match(start(['--heksy-85']),/^Starcie na rozdrożu\n[\s\S]*Kolej: Miran · 5 PA/);
 assert.match(start(['--heksy-85','--osobne']),/^Starcie na rozdrożu\n[\s\S]*Kolej: Miran · ruch 2 PA, działania 3 PA/);
 assert.match(start(['--srednia']),/^Dwa przesmyki · runda 1/);
 assert.match(start(['--mala']),/^Przy mnie · runda 1/);
 assert.match(entry.create({scenario:'heksy-85'}).show(),/^Starcie na rozdrożu/);
 assert.match(start(['--heksy-93']),/^Dwa przejścia pod urwiskiem/);
 assert.match(start(['--heksy-102']),/^Dwie chorągwie/);
 assert.match(start([]),/^Jeźdźcy skrzydeł\n[\s\S]*Magowie:[\s\S]*Maja · Mana: 5\/5/);
 const scene=require('../app/hex-scene.cjs'),hex=require('../app/hex-core.cjs');
 const g=hex.create({scenario:scene,name:scene.name,seed:36});
 assert.deepEqual(entry.create({scenario:'heksy-85'}).fact(),g.fact());
 const newer=hex.create({scenario:scene.formationsScene,name:scene.formationsScene.name,seed:36});
 assert.deepEqual(entry.create({scenario:'heksy-93'}).fact(),newer.fact());
 const withMorale=hex.create({scenario:scene.moraleScene,name:scene.moraleScene.name,seed:36});
 assert.deepEqual(entry.create({scenario:'heksy-102'}).fact(),withMorale.fact());
 const withMagic=hex.create({scenario:scene.magicScene,name:scene.magicScene.name,seed:36});
 assert.deepEqual(entry.create({scenario:scene.magicScene}).fact(),withMagic.fact());
 const chosen=require('../app/hex-variant-fracture.cjs');
 const withFracture=hex.create({scenario:chosen.scenario,name:chosen.scenario.name,seed:36,comboFactory:chosen.createCombo});
 assert.deepEqual(entry.create({variant:'fracture'}).fact(),withFracture.fact());
 const riders=require('../app/hex-scene-riders.cjs');
 assert.deepEqual(entry.create().fact(),hex.create({scenario:riders,name:riders.name,seed:36,comboFactory:chosen.createCombo}).fact());
 assert.match(entry.create({scenario:'dwa-przesmyki'}).show(),/^Dwa przesmyki · runda 1/);
 assert.equal(core.create().fact().cells.length,48);
});
test('odrzucony rozkaz nie porusza planszy ani strumienia; seed odtwarza rozkazy',()=>{
 const one=()=>core.create({seed:109,scenario:'dwa-przesmyki'});
 const a=one(),b=one();
 assert.equal(a.fact().cells.length,108);
 assert.deepEqual(a.fact().units.reduce((c,u)=>(c[u.side]++,c),{player:0,enemy:0}),{player:7,enemy:8});
 assert.throws(()=>a.step('999999'),/dostępny rozkaz/);
 assert.deepEqual(a.fact(),b.fact());assert.deepEqual(a.audit(),b.audit());
 for(let i=0;i<8;i++){const c=a.actions().find(x=>x.type==='attack')??a.actions()[0];a.order(c);b.order(c);}
 assert.deepEqual(a.audit(),b.audit());
 assert.ok(a.audit().events.some(e=>e.side==='enemy'&&e.damage>0));
});

test('rzeczywista pomoc starych bitew nie reklamuje niedostępnych heksowych rozkazów',()=>{
 const cli=path.resolve(__dirname,'../tools/przeprawa.cjs');
 for(const mode of ['--mala','--srednia']){
  const r=spawnSync(process.execPath,[cli,mode,'--seed','36'],{input:'pomoc\nwyjdź\n',encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');
  assert.match(r.stdout,/stan • rozkazy • pomoc • wyjdź/);
  assert.match(r.stdout,/Wpisz numer widocznego rozkazu/);
  assert.doesNotMatch(r.stdout,/podgląd N|zasięg IMIĘ/);
 }
 const h=spawnSync(process.execPath,[cli,'--seed','36'],{input:'pomoc\nwyjdź\n',encoding:'utf8'});
 assert.equal(h.status,0,h.stderr);assert.match(h.stdout,/podgląd N • zasięg IMIĘ/);
});
