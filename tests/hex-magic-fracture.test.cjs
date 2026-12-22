'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs'),fracture=require('../app/hex-magic-fracture.cjs');
const u=(id,side,q,r,w,sp,armor=0)=>[id,side,q,r,w,30,armor,sp];
const scene={width:10,height:7,formations:true,magic:true,morale:true,magicCombo:'fracture',mages:{M:{}},units:[u('M','player',1,3,'dagger',100),u('N','player',5,2,'sword',60),u('C','enemy',5,3,'sword',20,6),u('D','enemy',8,5,'sword',5)]};
test('Jeśli N odmawia legalnego ciosu, znak wygasa; to samo legalne pełne trafienie N kruszy pancerz',()=>{
 for(const use of [true,false]){
  const g=create({seed:36,scenario:scene,comboFactory:()=>fracture});
  const p=g.actions().find(x=>x.type==='prepare'&&x.target==='C');
  A.deepEqual(g.preview(p).spell.beneficiaries,['N']);g.step(g.idFor(p));
  let offered=false;
  for(let i=0;i<30&&!g.fact().finish&&!g.audit().events.some(x=>x.type==='fractureUsed'||x.type==='fractureExpired');i++){
   const f=g.fact(),cs=g.actions(),hit=f.active==='N'&&f.units.find(x=>x.id==='C').fracture?cs.find(x=>x.type==='attack'&&x.target==='C'):null;
   if(hit)offered=true;
   g.step(g.idFor(use&&hit?hit:cs.find(x=>x.type==='end')));
  }
  A.ok(offered);
  const end=g.audit().events.find(x=>x.type==='fractureUsed'||x.type==='fractureExpired');
  A.equal(end.type,use?'fractureUsed':'fractureExpired');
  if(use){A.equal(end.actor,'N');A.equal(end.armorLoss,2);}
 }
});
test('Pancerz może zejść przed rozwiązaniem czaru; wyjaśnia to widoczne zdarzenie',()=>{
 const v={id:'C',armor:0},events=[];
 A.ok(fracture.onSpell({u:{id:'M'},v,id:'bolt',log:(type,data)=>events.push({type,...data})}));
 A.equal(v.fracture,undefined);
 A.equal(events[0].type,'fractureNoArmor');
 A.match(fracture.explain(events[0]),/nie ma już pancerza/);
});

test('wskazówka ataku czyta tylko publiczny, aktywny znak i nie obiecuje trafienia',()=>{
 const variant=require('../app/hex-variant-fracture.cjs');
 A.equal(variant.createCombo({magicCombo:'embers'}),null);
 A.equal(variant.createCombo(variant.scenario),fracture);
 const u={id:'N',hp:8,side:'player'},v={id:'C',at:'3,2',hp:8,armor:4,side:'enemy',fracture:{by:'M'}};
 const f={active:'N',units:[u,v]},p={action:{type:'attack',actor:'N',target:'C'}};
 A.deepEqual(variant.describeAttack(f,p),{kind:'fracture',actor:'N',target:'C',at:'3,2',source:'M',
  text:'Zwykłe pełne trafienie może wykorzystać widoczny znak przed kolejką celu.'});
 for(const vv of [{...v,armor:0},{...v,fracture:null},{...v,fracture:{by:'N'}},{...v,hp:0}]){
  A.equal(variant.describeAttack({...f,units:[u,vv]},p),null);
 }
 A.equal(variant.describeAttack(f,{action:{...p.action,type:'push'}}),null);
});

test('na tej samej mapie równokosztowe ruchy tarczy dają blok albo rzeczywiste współdziałanie',()=>{
 const v=require('../app/hex-variant-fracture.cjs');
 // Publiczny prefiks z niezależnego odbioru C, nie wynik ślepej próby.
 const originalScene={"name":"Kamienny dziedziniec","width":10,"height":7,"formations":true,"morale":true,"magic":true,"magicCombo":"fracture","obstacles":["4,1","6,4","3,5"],"equipment":{"Tola":{"shield":true},"Wit":{"shield":true}},"mages":{"Maja":{"manaMax":5},"Wrona":{"manaMax":5}},"enemyGroups":[{"id":"straż","name":"Straż dziedzińca","style":"shield","members":["Wit","Pył"]},{"id":"skarpa","name":"Łucznicy z muru","style":"bow","members":["Wrona","Sroka"]}],"units":[["Maja","player",1,3,"dagger",20,1,100],["Olek","player",5,2,"sword",22,3,60],["Tola","player",2,4,"sword",23,6,12],["Iga","player",2,2,"bow",18,1,15],["Wit","enemy",5,3,"sword",27,8,20],["Pył","enemy",4,2,"dagger",18,0,14],["Wrona","enemy",8,3,"dagger",20,1,12],["Sroka","enemy",7,2,"bow",18,1,15]]};
 const head=[7,15,15,16,23,23,24,25],chances=[];
 for(const edge of ['4,3','4,4']){
  const g=create({seed:36,scenario:originalScene,comboFactory:v.createCombo});
  for(const id of head)g.step(id);
  const move=g.actions().find(x=>x.type==='move'&&x.to===edge);
  A.equal(move.cost,1);g.step(g.idFor(move));
  const strike=g.actions().find(x=>x.type==='attack'&&x.target==='Wit');
  A.ok(strike);chances.push(strike.odds);g.step(g.idFor(strike));
  for(let i=0;i<30&&!g.fact().finish&&!g.audit().events.some(e=>e.type==='spellBlocked'&&e.actor==='Maja'||e.type==='fractureUsed');i++){
   const cmd=g.actions().find(x=>x.type==='attack'&&v.describeAttack(g.fact(),g.preview(x)))??g.actions().find(x=>x.type==='end');
   g.step(g.idFor(cmd));
  }
  const events=g.audit().events;
  if(edge==='4,3'){
   A.ok(events.some(e=>e.type==='spellBlocked'&&e.blocker==='Tola'&&e.at===edge));
   A.ok(!events.some(e=>e.type==='fractureUsed'));
  }else{
   A.ok(events.some(e=>e.type==='fractureMarked'&&e.actor==='Maja'&&e.target==='Wit'));
   A.ok(events.some(e=>e.type==='fractureUsed'&&e.actor==='Olek'&&e.by==='Maja'&&e.armorLoss===2));
  }
 }
 A.deepEqual(chances[0],chances[1]);
});
