'use strict';
const {test}=require('node:test'),A=require('node:assert/strict');
const {create}=require('../tools/przeprawa.cjs');
const {boot}=require('../app/hex-screen.cjs');
const {spellLines,preparingMagic}=require('../app/hex-magic-readout.cjs');
const {variantScenario,comboReadout}=require('../app/hex-variant-index.cjs');
const page=()=>new class Node{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};}
 append(child){this.children.push(child);}replaceChildren(){this.children=[];}
 setAttribute(){}querySelector(){return null;}addEventListener(name,f){if(name==='click')this.click=f;}
}('main');
const all=n=>[n,...n.children.flatMap(all)];
test('wybrana wersja A jest domyślna, pozostałe warianty jawne',()=>{
 const original=create({seed:36,variant:'fracture'});A.equal(original.fact().name,variantScenario('fracture').name);
 A.equal(create({seed:36}).fact().name,'Jeźdźcy skrzydeł');
 A.ok(!original.fact().cells.some(c=>c.embers||c.bridge));
 for(const key of ['fracture','embers','bridge']){
  const g=create({seed:36,variant:key});A.equal(g.fact().name,variantScenario(key).name);
  A.doesNotMatch(g.show()+g.commands(true),/\[object Object\]/);
 }
});
test('wspólny opis przyjmuje tekst i obiekt, nie woła prywatnych getterów przygotowania',()=>{
 A.match(spellLines({spell:{aftereffect:{kind:'embers',text:'Powstanie Żar.'}}}).join(' '),/Po czarze: Powstanie Żar\./);
 A.doesNotMatch(spellLines({spell:{aftereffect:{kind:'unknown'}}}).join(' '),/\[object Object\]/);
 const preparing={spell:'bridge',turnsRemaining:1,range:4};
 for(const key of ['target','to'])Object.defineProperty(preparing,key,{get(){throw Error('Wrogi cel jest prywatny');}});
 A.match(preparingMagic({side:'enemy',magic:{preparing}},'bridge'),/Kładka.*1 własna kolejka.*zasięg: 4/);
 A.match(comboReadout({}, {effect:{combo:{type:'embersTriggered',at:'5,5'}}}).join(' '),/na F6 uruchomi Żar/);
});
test('po rozliczeniu rzeczywisty znacznik Kładki i Żaru pojawia się w tej samej fazie CLI i planszy',()=>{
 const saved=global.document;
 try{
  for(const [variant,indicator,keyword] of [['embers','Ż','Żar'],['bridge','K','Kładka do czasu']]){
   const root=page();global.document={createElement:tag=>new root.constructor(tag)};
   const gui=boot({root,variant,seed:36}),cli=create({variant,seed:36});
   A.ok(!all(root).some(x=>x.dataset.comboFields));A.doesNotMatch(cli.show(),/Aktywne pola:/);
   for(let i=0;i<28&&!cli.fact().cells.some(c=>c.embers||c.bridge)&&!cli.fact().finish;i++){
    const a=cli.actions().find(c=>c.type==='prepare'&&cli.preview(c).spell.aftereffect&&!cli.preview(c).spell.blockedBy)??cli.actions().find(c=>c.type==='end');
    const id=cli.idFor(a);
    all(root).find(x=>x.dataset.order===String(id)).click();
    all(root).find(x=>x.dataset.confirm==='true').click();cli.step(String(id));
    A.deepEqual(gui.fact(),cli.fact());
   }
   const c=cli.fact().cells.find(x=>x.embers||x.bridge);A.ok(c);
   const label=String.fromCharCode(65+c.q)+(c.r+1);
   const line=cli.show().split('\n').find(l=>l.startsWith('Aktywne pola:'));
   A.ok(line.includes(label+' · '+keyword));
   A.ok(cli.show().split('\n').some(l=>l.includes(label+':'+indicator)||l.includes('+'+indicator)));
   A.ok(all(root).some(x=>x.dataset.comboFields&&x.textContent.includes(label+' · '+keyword)));
   A.ok(all(root).some(x=>x.dataset.hex===c.id&&all(x).some(n=>n.textContent.includes(indicator))));
  }
 }finally{global.document=saved;}
});

test('odmowa czaru polowego mówi o niedostępnym polu, bez zmiany decyzji i bez współrzędnych',()=>{
 const seq=[1,7,13,6,18,23,23,25,26,29,37,44,39,54,54,6,17,19,23,25];
 const cli=create({seed:36,variant:'bridge'});
 for(const id of seq)cli.step(String(id));
 const ev=cli.fact().events.find(e=>e.type==='spellInterrupted'&&e.spell==='bridge'&&e.reason==='range-or-absent');
 A.ok(ev);A.ok(!Object.hasOwn(ev,'to')&&!Object.hasOwn(ev,'target'));
 const own=cli.fact().events.find(e=>e.type==='bridgeOpen'), opponent=cli.fact().events.find(e=>e.type==='bridgeCross');
 A.equal(opponent.actor,ev.actor);A.equal(opponent.to,own.to);
 const line=cli.explain(ev);A.match(line,/Kładka: czar nie zadziałał, bo wybranego pola nie dało się już użyć/);
 A.doesNotMatch(line,/\b[A-Z][1-9]\d*\b|cel poza zasięgiem/);A.ok(cli.show().includes(line));
 const saved=global.document,root=page();
 try{
  global.document={createElement:tag=>new root.constructor(tag)};
  const gui=boot({root,variant:'bridge',seed:36});
  for(const id of seq){all(root).find(x=>x.dataset.order===String(id)).click();all(root).find(x=>x.dataset.confirm==='true').click();}
  A.deepEqual(gui.fact(),cli.fact());
  A.ok(all(root).some(n=>n.textContent===line));
 }finally{global.document=saved;}
 const refusal={type:'spellInterrupted',actor:'Mag',spell:'bolt',reason:'range-or-absent'};
 A.match(create({variant:'embers'}).explain(refusal),/Żar: czar nie zadziałał, bo wybranego pola nie dało się już użyć/);
 A.equal(create({variant:'fracture'}).explain(refusal),'Mag · przerwano Skupiony pocisk — cel poza zasięgiem albo opuścił pole.');
 A.equal(create().explain(refusal),'Mag · przerwano Skupiony pocisk — cel poza zasięgiem albo opuścił pole.');
 const displacement={...refusal,spell:'bridge',reason:'displacement'};
 A.match(cli.explain(displacement),/przerwano Kładka po przesunięciu/);
});
