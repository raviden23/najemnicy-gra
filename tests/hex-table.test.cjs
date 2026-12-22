'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {boot}=require('../app/hex-screen.cjs');
const old=require('../app/hex-scene.cjs');
const {variantScenario}=require('../app/hex-variant-index.cjs');
function surface(){
 class E{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};}
  append(e){this.children.push(e);}replaceChildren(){this.children=[];}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){this[k]=f;}
  querySelector(){return null;}
 }
 const root=new E('main'),document={createElement:n=>new E(n)};
 root.ownerDocument=document;
 return {root,document};
}
const flat=e=>[e,...e.children.flatMap(flat)];
test('na każdej scenie podświetlenie to legalny rozkaz; hover nie rozlicza, klik robi krok',()=>{
 const saved=global.document;
 try{for(const scenario of [old,old.formationsScene,old.moraleScene,variantScenario('fracture'),variantScenario('bridge')]){
  const {root,document}=surface();global.document=document;
  const g=boot({root,scenario,seed:36,mockup:true}), f=g.fact(), before=g.audit();
  flat(root).find(x=>x.dataset.selectUnit===f.active).click();
  const choices=flat(root).filter(x=>x.dataset.legalOrders);
  for(const tile of choices)for(const id of tile.dataset.legalOrders.split(' '))assert.ok(g.actions().some(a=>String(g.idFor(a))===id));
  const move=choices.find(x=>x.className.includes('walkable'));assert.ok(move);
  move.pointerenter();assert.deepEqual(g.audit(),before);assert.deepEqual(g.fact(),f);
  move.click();assert.deepEqual(g.fact(),f);
  flat(root).find(x=>x.dataset.confirm==='true').click();
  assert.ok(g.audit().events.slice(f.events.length).some(x=>x.type==='move'));
 }}finally{global.document=saved;}
});
test('cztery zakładki kadrów używają prawdziwego stanu i tego samego widoku',()=>{
 const saved=global.document;try{
 for(const shot of ['wybor','atak','czar','koniec']){
  const {root,document}=surface();global.document=document;
  const game=boot({root,seed:36,mockup:true,shot}),m=flat(root);
  if(shot==='wybor'){assert.ok(m.some(x=>x.className?.includes('walkable')&&x.dataset.legalOrders));assert.ok(m.some(x=>x.className?.includes('targetable')&&x.dataset.legalOrders));}
  if(shot==='atak')assert.ok(m.some(x=>x.dataset.confirm==='true'));
  if(shot==='czar'){assert.ok(m.some(x=>x.className.includes('spell-area')));assert.ok(game.fact().units.some(x=>x.magic?.preparing));}
  if(shot==='koniec'){assert.ok(game.fact().finish);assert.equal(game.actions().length,0);}
 }
 }finally{global.document=saved;}
});

test('podgląd szkody zwykłego ciosu korzysta z tej samej formuły i nie zmienia rzutu',()=>{
 const core=require('../app/hex-core.cjs');
 const g=core.create({seed:36,scenario:old});
 const move=g.actions().find(c=>c.type==='move'&&c.to==='1,3');assert.ok(move);g.order(move);
 const attack=g.actions().find(c=>c.type==='attack'&&c.target==='Ruda');assert.ok(attack);
 const before=JSON.stringify(g.audit()), projection=g.preview(attack);
 assert.equal(JSON.stringify(g.audit()),before);
 g.order(attack);
 const actual=g.audit().events.find(e=>e.type==='attack'&&e.actor===attack.actor&&e.target===attack.target);
 assert.ok(actual);
 if(actual.outcome==='miss'){assert.equal(actual.hpLoss,0);assert.equal(actual.armorLoss,0);}
 else assert.deepEqual(projection.directDamage[actual.outcome],{armorLoss:actual.armorLoss,hpLoss:actual.hpLoss});
});

test('wybrana figura wyjaśnia brak legalnego celu bez wykonania rozkazu',()=>{
 const saved=global.document;try{
  const {root,document}=surface();global.document=document;
  const game=boot({root,seed:36,mockup:true}), f=game.fact(), before=game.audit();
  const enemy=f.units.find(u=>u.side==='enemy'&&!game.reach(f.active).includes(u.at)&&!game.actions().some(c=>c.target===u.id));assert.ok(enemy);
  flat(root).find(x=>x.dataset.selectUnit===f.active).click();
  flat(root).find(x=>x.dataset.hex===enemy.at).click();
  const hud=flat(root).find(e=>e.className==='table-hud');
  assert.ok(flat(hud).some(e=>e.textContent==='Brak legalnego rozkazu na tę postać.'));
  assert.ok(flat(hud).some(e=>e.textContent==='Poza zasięgiem zwykłego ciosu '+f.active+'.'));
  assert.ok(!flat(hud).some(e=>e.dataset.confirm));assert.deepEqual(game.audit(),before);
 }finally{global.document=saved;}
});

test('cztery jawne dekoracje na każdej planszy nie zmieniają rozkazów, PA ani audytu',()=>{
 const riders=require('../app/hex-scene-riders.cjs');
 const scenes=[riders,variantScenario('fracture'),variantScenario('bridge'),old.moraleScene,old.formationsScene,old];
 const saved=global.document;
 const snapshot=g=>({fact:g.fact(),actions:g.actions().map(c=>({id:g.idFor(c),order:c,preview:g.preview(c)})),audit:g.audit()});
 let enteredDecoration=0;
 try{for(const scenario of scenes){
  const mount=tableDecorations=>{const {root,document}=surface();global.document=document;return {root,g:boot({root,scenario,seed:36,mockup:true,tableDecorations})};};
  const on=mount(true),off=mount(false);
  assert.deepEqual(snapshot(on.g),snapshot(off.g),scenario.name);
  const tiles=flat(on.root).filter(e=>e.dataset.decor);
  assert.equal(tiles.length,4,scenario.name);
  assert.equal(flat(off.root).filter(e=>e.dataset.decor).length,0,scenario.name);
  assert.deepEqual(tiles.map(e=>e.dataset.decor).sort(),['gravel','gravel','puddle','puddle']);
  const f=on.g.fact(),functional=f.cells.filter(c=>c.obstacle||c.lowWall||c.elevation),byId=new Map(f.cells.map(c=>[c.id,c]));
  for(const tile of tiles){
   const p=byId.get(tile.dataset.hex);
   assert.equal(p.moveCost,1);
   assert.ok(functional.every(q=>Math.max(Math.abs(p.q-q.q),Math.abs(p.r-q.r),Math.abs(p.q+p.r-q.q-q.r))>=2));
   assert.match(tile.title,/dekoracja.*Koszt podłoża: 1 PA/);
  }
  const moved=on.g.actions().find(c=>c.type==='move'&&tiles.some(t=>t.dataset.hex===c.to));
  if(moved)enteredDecoration++;
  const c=moved??on.g.actions().find(c=>c.type==='move');
  assert.ok(c);
  const legal=off.g.actions().find(a=>off.g.idFor(a)===on.g.idFor(c));
  on.g.order(c);off.g.order(legal);
  assert.deepEqual(snapshot(on.g),snapshot(off.g),scenario.name);
 }
 assert.ok(enteredDecoration>0,'Przynajmniej jeden publiczny legalny krok wchodzi na dekorację.');
 }finally{global.document=saved;}
});
