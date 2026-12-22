'use strict';
const {test}=require('node:test'),A=require('node:assert/strict');
const {boot,decisionSummary}=require('../app/hex-screen.cjs');
const {create}=require('../tools/przeprawa.cjs');
const base=require('../app/hex-scene.cjs');

class Node{
 constructor(){this.children=[];this.dataset={};this.style={};}
 append(child){this.children.push(child);}
 replaceChildren(){this.children=[];}
 setAttribute(){} querySelector(){return null;} addEventListener(k,f){if(k==='click')this.click=f;}
}
const flat=n=>[n,...n.children.flatMap(flat)];
const unit=(id,side,q,r,weapon,hp,armor,speed)=>[id,side,q,r,weapon,hp,armor,speed];
const basic=(over)=>({name:'Próba listy',width:8,height:6,formations:true,morale:true,...over});
const collision=basic({obstacles:['4,2'],moraleStart:{Cel:32},units:[
 unit('Stróż','player',2,2,'hammer',25,5,100),unit('Łuna','player',3,3,'sword',20,2,12),unit('Cel','enemy',3,2,'sword',18,1,10)
]});
const pull=basic({units:[
 unit('Stróż','player',1,2,'hook',25,5,100),unit('Łuna','player',2,3,'sword',20,2,12),unit('Cel','enemy',3,2,'sword',18,1,10)
]});
const duel=basic({moraleStart:{Cel:32},units:[
 unit('Stróż','player',2,2,'sword',25,5,100),unit('Łuna','player',3,3,'sword',20,2,12),unit('Cel','enemy',3,2,'sword',18,1,10)
]});
function prove(options,type,expected,choose=()=>true){
 const root=new Node(),prev=global.document;
 try{
  global.document={createElement:()=>new Node()};
  const cli=create({seed:36,...options}),gui=boot({root,seed:36,...options});
  A.deepEqual(cli.fact(),gui.fact());
  const a=cli.actions().find(c=>c.type===type&&choose(cli.preview(c)));
  A.ok(a,'musi istnieć realny rozkaz '+type);
  const snapshot=JSON.stringify([cli.fact(),cli.audit(),cli.actions().map(cli.idFor)]);
  const f=cli.fact(),d=cli.preview(a),id=String(cli.idFor(a));
  const suffix=decisionSummary(f,d,{counterattack:options.counterattack,magic:!!d.spell||!!options.scenario?.magic,combo:options.variant??options.scenario?.magicCombo});
  const lines=cli.commands(false);
  A.equal(cli.step('rozkazy'),lines);
  const listed=lines.split('\n').find(x=>x.startsWith(id+'. '));
  const button=flat(root).find(n=>n.dataset.order===id);
  A.ok(suffix&&listed.endsWith(suffix)&&button.textContent.endsWith(suffix));
  A.ok(!listed.includes('[object Object]'));
  for(const regex of expected){A.match(listed,regex);A.match(button.textContent,regex);}
  A.equal(JSON.stringify([cli.fact(),cli.audit(),cli.actions().map(cli.idFor)]),snapshot);
  A.ok(typeof cli.step('podgląd '+id)==='string');
 }finally{global.document=prev;}
}
test('pchnięcie podaje faktyczne pole, zderzenie, straty i przewagę bez osobnego podglądu',()=>{
 prove({scenario:collision},'push',[/Pole celu: D3/,/zderzenie: przeszkoda na E3/,/pancerz −1/,/PŻ −1/,/w zasięgu|dosięgną/,/Wokół celu:/],d=>!!d.effect?.blockedBy);
});
test('hak lub zamiana zachowują zwykłe legalne pole i sojusznika w zasięgu',()=>{
 prove({scenario:pull},'pull',[/Pole celu:/,/po ruchu dosięgną: Łuna/,/Wokół celu:/],d=>d.effect?.alliesInRange?.includes('Łuna'));
});
test('atak pokazuje trzy szanse, przewagę, ryzyko załamania i legalny kontratak',()=>{
 prove({scenario:duel,counterattack:true},'attack',[/Trafienie \d+%.*draśnięcie \d+%.*pudło \d+%/,/Wokół celu:/,/blisko załamania/,/Kontratak: Cel/]);
});
test('czar pokazuje skutek i wykonawcę przed decyzją, nie ujawnia prywatnego celu wroga',()=>{
 prove({variant:'embers'},'prepare',[/Koszt many:/,/Po czarze: Pozostawi Żar/,/Może wykorzystać: /],d=>d.spell?.beneficiaries?.length>0);
});
test('dawna lista etapu 8 i 9 używa tych samych informacji, bez zmiany archiwów lub reguł',()=>{
 const g=create({scenario:'heksy-93',seed:36}), n=create({scenario:'heksy-102',seed:36});
 A.equal(g.fact().name,base.formationsScene.name);A.equal(n.fact().name,base.moraleScene.name);
 A.equal(g.commands(false),g.step('rozkazy'));A.equal(n.commands(false),n.step('rozkazy'));
 A.doesNotMatch(g.commands(false)+n.commands(false),/Koszt many:/);
});

test('ruch ujawnia sprawcę reakcji, nie przenosi szans ze starego heksu na nowe pole',()=>{
 const option={seed:991,scenario:basic({units:[
  unit('M','player',2,2,'sword',1,0,100),unit('A','enemy',3,2,'sword',15,0,5),
  unit('B','enemy',2,3,'sword',15,0,4),unit('O','player',0,4,'sword',15,0,3)
 ]})};
 const root=new Node(),prev=global.document;
 try{
  global.document={createElement:()=>new Node()};
  const cli=create(option),gui=boot({root,...option});
  const step=cli.actions().find(x=>x.type==='move'&&x.to==='1,2');
  A.ok(step);A.ok(step.reactions.some(r=>r.actor==='A'));
  const id=String(cli.idFor(step));
  const b=flat(root).find(n=>n.dataset.order===id);
  const before=[cli.fact(),cli.audit()];
  const list=cli.commands(false).split('\n').find(x=>x.startsWith(id+'. '));
  const detail=cli.step('podgląd '+id);
  b.click();
  const visual=flat(root).map(n=>n.textContent??'');
  for(const line of [list,b.textContent,detail,visual.find(x=>x.startsWith('Cios przy odejściu: A'))]){
   A.match(line,/Cios przy odejściu: A/);
   A.doesNotMatch(line,/\d+%|tylko pełne/);
  }
  A.deepEqual([cli.fact(),cli.audit()],before);
  cli.step(id);
  const answer=cli.audit().events.find(x=>x.type==='attack'&&x.actor==='A'&&x.target==='M');
  A.equal(answer.outcome,'graze');A.equal(answer.fallen,true);
 }finally{global.document=prev;}
});
