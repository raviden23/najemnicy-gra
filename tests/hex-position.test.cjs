'use strict';
const {test}=require('node:test'),A=require('node:assert/strict');
const {create}=require('../app/hex-core.cjs');
const u=(id,side,q,r,weapon,speed=10)=>[id,side,q,r,weapon,20,0,speed];
const scene=(units,extra={})=>({width:9,height:6,formations:true,units,...extra});
const attack=(g,id)=>g.actions().find(c=>c.type==='attack'&&c.target===id);
const get=(g,id)=>g.fact().units.find(v=>v.id===id);

test('strzał: przechwytuje pierwsza osoba obu stron; murek nadal zmienia szanse celu',()=>{
 for(const side of ['player','enemy']){
  const units=[u('Łuk','player',1,2,'bow',100),u('Osłona',side,3,2,'dagger'),u('Cel','enemy',5,2,'sword'),u('Drugi','enemy',6,2,'dagger')];
  const open=create({seed:36,scenario:scene(units)}),wall=create({seed:36,scenario:scene(units,{lowWalls:['2,2']})});
  const a=attack(open,'Cel'),b=attack(wall,'Cel'),audit=wall.audit();
  const p=wall.preview(b),risk=p.position.intercepts.find(x=>x.id==='Osłona');
  A.deepEqual(p.position.walls,[{at:'2,2'}]);A.equal(risk.chancePct,30);
  A.ok(a.odds.hit>b.odds.hit);A.deepEqual(wall.audit(),audit);
  A.ok(p.position.intercepts.reduce((sum,x)=>sum+x.chancePct,0)<b.odds.miss);
  wall.step(wall.idFor(b));
  A.equal(get(wall,'Osłona').hp,16);A.equal(get(wall,'Cel').hp,20);
  A.equal(wall.audit().draws.length,1);
  A.ok(wall.audit().events.some(e=>e.type==='shotIntercepted'&&e.intended==='Cel'&&e.target==='Osłona'));
 }
});

test('pudło zadaje rzeczywistą szkodę za celem, nie dwóm jednostkom',()=>{
 const g=create({seed:4185,scenario:scene([u('Łuk','player',1,2,'bow',100),u('Cel','enemy',5,2,'sword'),u('Drugi','enemy',6,2,'dagger')])});
 const a=attack(g,'Cel');A.ok(g.preview(a).position.intercepts.some(x=>x.id==='Drugi'&&x.chancePct>0));
 g.step(g.idFor(a));A.equal(g.audit().draws.length,1);
 A.equal(get(g,'Cel').hp,20);A.equal(get(g,'Drugi').hp,16);
});

test('wysokość zmienia legalność przed decyzją, a zwykły blok czaru działa z obu stron',()=>{
 const bow=[u('Łuk','player',1,2,'bow',100),u('Cel','enemy',6,2,'sword')];
 A.equal(attack(create({scenario:scene(bow)}),'Cel'),undefined);
 const g=create({scenario:scene(bow,{elevation:{'1,2':1}})}),a=attack(g,'Cel');
 A.ok(a);A.deepEqual(g.preview(a).position.elevation,{relation:'higher',rangeBonus:1});
 for(const side of ['player','enemy']){
  const units=[u('Mag','player',1,2,'dagger',100),u('Tarcza',side,3,2,'sword'),u('Cel','enemy',6,2,'sword')];
  const game=create({scenario:scene(units,{magic:true,mages:{Mag:{}},equipment:{Tarcza:{shield:true}},elevation:{'1,2':1}})});
  const spell=game.actions().find(c=>c.type==='prepare'&&c.target==='Cel');
  A.ok(spell);A.equal(game.preview(spell).spell.range,5);A.equal(game.preview(spell).spell.blockedBy.id,'Tarcza');
 }
});

test('plecy zmieniają szansę niezależnie od liczebności; Cofnij wraca ze zwrotem',()=>{
 const units=[u('A','player',2,2,'sword',100),u('B','enemy',3,2,'sword')];
 const front=create({scenario:scene(units,{facings:{B:3}})}),rear=create({scenario:scene(units,{facings:{B:0}})});
 const a=attack(front,'B'),b=attack(rear,'B');
 A.equal(front.preview(a).position.rear,false);A.equal(rear.preview(b).position.rear,true);A.ok(b.odds.hit>a.odds.hit);
 const clean=create({scenario:scene([units[0],u('B','enemy',8,5,'sword')])}),pre=clean.fact();
 const move=clean.actions().find(x=>x.type==='move'&&x.to==='1,2');
 clean.step(clean.idFor(move));A.equal(get(clean,'A').facing,3);
 clean.step(clean.idFor(clean.actions().find(x=>x.type==='undo')));
 A.deepEqual(clean.fact(),pre);
});

test('publiczne przygotowanie wysokości: baza i dodatkowe pole w dół przed rzeczywistym trafieniem',()=>{
 const {create:entry}=require('../tools/przeprawa.cjs');
 const units=[['P','player',1,2,'sword',25,4,17],['MagE','enemy',6,2,'dagger',15,3,25],['Cichy','enemy',7,5,'sword',15,3,6]];
 const make=elevation=>entry({seed:36,scenario:scene(units,{elevation,magic:true,morale:true,mages:{MagE:{manaMax:5}}})});
 const g=make({'6,2':1}), mag=get(g,'MagE'), prep=mag.magic.preparing;
 A.equal(prep.range,5); A.equal(prep.baseRange,4);
 A.ok(!Object.hasOwn(prep,'target')&&!Object.hasOwn(prep,'to'));
 A.match(g.show(),/zasięg: 4; 5 tylko w dół/);
 const prepared=g.audit().events.find(e=>e.type==='spellPrepare'&&e.actor==='MagE');
 A.match(g.explain(prepared),/zasięg 4; 5 tylko w dół/);
 const end=g.actions().find(c=>c.type==='end');g.step(g.idFor(end));
 A.ok(g.audit().events.some(e=>e.type==='spellCast'&&e.actor==='MagE'&&e.target==='P'));
 const plateau=Object.fromEntries(g.fact().cells.map(c=>[c.id,1])),flat=make(plateau);
 A.equal(get(flat,'MagE').magic.preparing?.range??4,4);
 A.doesNotMatch(flat.show(),/5 tylko w dół/);
 A.doesNotMatch(make({}).show(),/5 tylko w dół/);
});

test('widoczna plansza: badge skupienia nie zawyża płaskiego zasięgu i nie ujawnia celu',()=>{
 const {boot}=require('../app/hex-screen.cjs');
 class Node{
  constructor(){this.children=[];this.dataset={};this.style={};this.textContent='';}
  append(child){this.children.push(child);}replaceChildren(){this.children=[];}
  setAttribute(){}addEventListener(){}querySelector(){return null;}
 }
 const keep=global.document, flat=n=>[n,...n.children.flatMap(flat)];
 try{
  global.document={createElement:()=>new Node()};
  for(const raised of [true,false]){
   const units=[['P','player',raised?1:2,2,'sword',25,4,17],['MagE','enemy',6,2,'dagger',15,3,25],['Cichy','enemy',7,5,'sword',15,3,6]];
   const scenario=scene(units,{elevation:raised?{'6,2':1}:{},magic:true,morale:true,mages:{MagE:{manaMax:5}}});
   const root=new Node(),g=boot({root,scenario,seed:36});
   const hex=flat(root).find(e=>e.dataset.hex==='6,2'),badge=flat(hex).find(e=>e.dataset.preparationBadge==='true');
   A.ok(badge);A.match(badge.textContent,raised?/Skupia 1 · zas\. 4 \+1↓$/:/Skupia 1 · zas\. 4$/);
   A.equal(badge.title,raised?'Zasięg: 4; 5 tylko w dół.':'Zasięg: 4.');
   A.doesNotMatch(badge.textContent+badge.title,/Cel| P\b/);
   const prep=get(g,'MagE').magic.preparing;A.ok(!Object.hasOwn(prep,'target')&&!Object.hasOwn(prep,'to'));
  }
 }finally{global.document=keep;}
});
