'use strict';
const {test}=require('node:test'), A=require('node:assert/strict');
const scene=require('../app/hex-scene.cjs').moraleScene;
const {create}=require('../tools/przeprawa.cjs');
const {distance,weapons}=require('../app/hex-core.cjs');
const {moraleEventLine,positionalSummary}=require('../app/hex-screen.cjs');
const {breakdownLines,numbersText}=require('../app/hex-morale-readout.cjs');
test('pierwszy ekran ma dwa różne rozkazy oddziałów i morale, bez darmowego ciosu otwarcia',()=>{
 const g=create({seed:36,scenario:'heksy-102'}), f=g.fact(), screen=g.show();
 A.equal(f.name,scene.name);A.equal(f.enemyGroups.length,2);
 A.equal(new Set(f.enemyGroups.map(x=>x.order)).size,2);
 for(const u of f.units)A.match(screen,new RegExp(u.id+' · Morale: '+u.morale));
 for(const group of f.enemyGroups)A.ok(screen.includes(group.name+' — '+group.order));
 const cells=new Map(f.cells.map(x=>[x.id,x]));
 for(const e of f.units.filter(u=>u.side==='enemy'))for(const p of f.units.filter(u=>u.side==='player')){
  const d=distance(cells.get(p.at),cells.get(e.at)),w=weapons[e.weapon];
  A.ok(d<w.min||d>w.max,e.id+' → '+p.id+' z dystansu '+d);
 }
 A.ok(!create({seed:36,scenario:'heksy-93'}).show().includes('Rozkazy oddziałów wroga:'));
 A.ok(!create({seed:36,scenario:'heksy-85'}).show().includes('Rozkazy oddziałów wroga:'));
});
test('odczyt listy nie ukrywa kolizji, adresatów i geometrii po ruchu',()=>{
 const collision={type:'push',actor:'Lena',target:'Wit',from:'2,5',to:'2,5',blockedBy:{type:'unit',at:'3,5',id:'Ada'}};
 const g={explain(){throw Error('Użyto starej etykiety.');}};
 A.equal(moraleEventLine(g,collision),'Lena przesuwa: Wit. Zderzenie na D6: postać Ada.');
 A.equal(moraleEventLine(g,{type:'collision',target:'Ada',at:'3,5',armorLoss:2,hpLoss:0}),'Ada · zderzenie na D6 · pancerz −2.');
 A.match(positionalSummary({action:{type:'push'},effect:{blockedBy:collision.blockedBy,alliesInRange:[],impact:[{id:'Ada',armorLoss:2,hpLoss:0}]}}),/Ada \(pancerz −2\)/);
 A.match(positionalSummary({action:{type:'pull'},effect:{alliesInRange:['Ira']}}),/po ruchu dosięgną: Ira/);
 A.match(numbersText({attackers:3,supporters:1,bonus:10}),/3.+1.+\+10 pkt proc\./);
 A.match(breakdownLines({side:'enemy',firstCause:{actor:'Wit',reason:'death',source:'Borys'}}).join(' '),/Wrogowie się załamali.*Początek załamania.*Wit.*Borys/);
});

test('naturalna bitwa kończy się żywym odwrotem i podaje powód braku rozkazów',()=>{
 const g=create({seed:36,scenario:'heksy-102'}), ids=[];
 for(let i=0;i<100&&!g.fact().finish;i++){
  const c=g.actions().find(a=>a.type==='end'); A.ok(c);
  const id=String(g.idFor(c));ids.push(id);g.step(id);
 }
 const end=g.fact();
 A.equal(end.finish,'loss');A.equal(end.breakdown.side,'player');
 const living=end.units.filter(u=>u.side==='player'&&u.retreated&&u.hp>0);
 A.ok(living.length);A.equal(end.active,null);A.deepEqual(end.queue,[]);A.equal(g.commands(true),'');
 A.match(g.show(),/Początek załamania/);A.match(g.show(),/Wycofali się żywi:/);A.match(g.show(),/Polegli:/);
 const again=create({seed:36,scenario:'heksy-102'});for(const id of ids)again.step(id);
 A.equal(again.show(),g.show());A.deepEqual(again.audit(),g.audit());
});

test('domyślne boot i jawne warianty uruchamiają właściwą planszę bez podawania sceny',()=>{
 const {boot}=require('../app/hex-screen.cjs'), prev=global.document;
 class E{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};}
  append(x){this.children.push(x);}setAttribute(){}replaceChildren(){this.children=[];}
  addEventListener(){}querySelector(){return null;}
 }
 try{
  global.document={createElement:tag=>new E(tag)};
  for(const [params,title] of [[{},'Jeźdźcy skrzydeł'],[{counterattack:false},'Jeźdźcy skrzydeł'],[{scenario:scene},'Dwie chorągwie'],[{legacy:true},'Starcie na rozdrożu'],[{counterattack:true},'Dwa przejścia pod urwiskiem']]){
   const root=new E('main');const game=boot({root,seed:36,...params});
   A.equal(root.children.find(x=>x.tag==='h1').textContent,title);
   A.equal(game.fact().name,title);
  }
 }finally{global.document=prev;}
});
