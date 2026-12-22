'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {create}=require('../tools/przeprawa.cjs');

test('Pęknięcie: dwaj opancerzeni kandydaci i różne jawne okna wsparcia',()=>{
 const g=create({seed:36,variant:'fracture'}), f=g.fact();
 assert.equal(f.name,'Kamienny dziedziniec');
 const opening=g.actions().filter(a=>a.type==='prepare'&&g.preview(a).spell.beneficiaries?.length);
 const a=opening.find(a=>a.target==='Wit'), b=opening.find(a=>a.target==='Pył');
 assert.ok(a&&b);
 assert.ok([a,b].every(c=>f.units.some(u=>u.id===c.target&&u.armor>=4)));
 const first=id=>f.queue.findIndex(u=>u.id===id);
 assert.ok(first(a.target)>=0&&first(b.target)>=0&&first(a.target)!==first(b.target));
 const line=a=>g.commands(true).split('\n').find(l=>l.startsWith(g.idFor(a)+'. '));
 assert.match(line(a),/Przed kolejką celu mogą zdążyć: Olek\./);
 assert.match(line(b),/Przed kolejką celu mogą zdążyć: Olek, Iga\./);
});
test('Pęknięcie: wróg sam przygotowuje, oznacza i inna postać wykorzystuje',()=>{
 const g=create({seed:36,variant:'fracture'}); let i=0, used;
 for(;i<30&&!g.fact().finish&&!used;i++){
  const pick=g.actions().find(a=>a.type==='attack')??g.actions().find(a=>a.type==='end');
  assert.ok(pick); g.step(g.idFor(pick));
  used=g.audit().events.find(e=>e.type==='fractureUsed');
 }
 const e=g.audit().events;
 assert.equal(used?.by,'Wrona');assert.equal(used.actor,'Sroka');assert.ok(used.armorLoss>0);
 assert.ok(e.some(x=>x.type==='fractureMarked'&&x.actor===used.by&&x.target===used.target));
 assert.ok(!e.some(x=>x.type==='spellPrepare'&&x.actor==='Maja'));
 assert.match(g.show(),/Sroka wykorzystuje pęknięcie/);
});
test('Pęknięcie: pusta kolejka przygotowania mija, bez zmiany kosztu ani ujawnienia celu',()=>{
 const g=create({seed:36,variant:'fracture'}),ids=[];
 const step=c=>{assert.ok(c);ids.push(g.idFor(c));g.step(ids.at(-1));};
 for(let i=0;i<12&&!(g.fact().active==='Maja'&&g.fact().tick===1);i++)step(g.actions().find(c=>c.type==='end'));
 assert.equal(g.fact().tick,1);
 const c=g.actions().find(a=>a.type==='prepare'&&a.target==='Pył');assert.ok(c);
 const mana=g.fact().units.find(u=>u.id==='Maja').magic.mana, cost=g.preview(c).spell.manaCost;
 step(c);
 assert.equal(g.fact().units.find(u=>u.id==='Maja').magic.mana,mana-cost+1); // 1 mana as the skipped activation begins.
 for(let i=0;i<10&&!g.audit().events.some(e=>e.type==='mageAutoEnd');i++)step(g.actions().find(c=>c.type==='end'));
 const state=g.fact(),before=g.audit(),actions=g.actions();
 assert.ok(before.events.some(e=>e.type==='mageAutoEnd'&&e.actor==='Maja'&&e.reason==='preparing'));
 assert.ok(actions.some(c=>c.type!=='end'));assert.match(g.show(),/podtrzymuje przygotowanie/);
 g.commands(true);assert.deepEqual(g.audit(),before);
 for(const u of state.units.filter(u=>u.side==='enemy'&&u.magic?.preparing)){assert.ok(!('target' in u.magic.preparing));assert.ok(!('to' in u.magic.preparing));}
 const replay=create({seed:36,variant:'fracture'});for(const id of ids)replay.step(id);
 assert.deepEqual(replay.audit(),before);assert.deepEqual(replay.fact(),state);
});
test('Po Iskrze 3 PA pozostają dostępne przy legalnym ruchu lub ciosie',()=>{
 const {create:core}=require('../app/hex-core.cjs');
 const g=core({seed:36,scenario:{width:7,height:6,formations:true,magic:true,mages:{Maja:{}},units:[['Maja','player',2,2,'sword',20,0,100],['A','player',3,3,'sword',20,0,5],['E','enemy',3,2,'sword',20,0,10]]}});
 const c=g.actions().find(c=>c.type==='cast'&&c.spell==='spark');assert.ok(c);g.step(g.idFor(c));
 assert.equal(g.fact().active,'Maja');assert.equal(g.fact().ap.shared,3);
 assert.ok(g.actions().some(c=>c.type==='attack'));assert.ok(g.actions().some(c=>c.type==='move'));
 assert.ok(!g.audit().events.some(e=>e.type==='mageAutoEnd'));
});

test('Całkowicie odcięte strony zwracają sterowanie z legalnym końcem kolejki',()=>{
 const {create:core}=require('../app/hex-core.cjs');
 const scenario={width:10,height:7,formations:true,morale:true,magic:true,mages:{P:{}},obstacles:['1,0','0,1','8,6','9,5'],units:[['P','player',0,0,'sword',20,1,20],['E','enemy',9,6,'sword',20,0,10]]};
 const x=core({scenario,seed:36}),y=core({scenario,seed:36});
 for(const g of [x,y]){
  assert.equal(g.fact().finish,null);
  assert.deepEqual(g.actions().map(c=>c.type),['end']);
  assert.equal(g.audit().draws.length,0);
  assert.ok(g.audit().events.filter(e=>e.type==='mageAutoEnd').length<12);
  g.step(g.idFor(g.actions()[0]));
  assert.deepEqual(g.actions().map(c=>c.type),['end']);
  assert.deepEqual(g.fact().units.map(u=>[u.at,u.hp]),[['0,0',20],['9,6',20]]);
 }
 assert.deepEqual(x.fact(),y.fact());assert.deepEqual(x.audit(),y.audit());
});
