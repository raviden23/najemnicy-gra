'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const core = require('../app/hex-core.cjs');
const {create} = require('../tools/przeprawa.cjs');
const scenario = require('../app/hex-scene-embers.cjs');
const {createEmbersPlugin} = require('../app/hex-magic-embers.cjs');

const mark = (f, u, to, extras={}) => {
 const entries=[];
 const ok=f.onSpell({u,id:'bolt',to,log:(type,properties)=>entries.push({type,...properties}),...extras});
 return {ok,entries};
};
const fighter=(id,side)=>({id,side,at:'1,1',hp:9});
const event=(type,actor,subject,to)=>({kind:type,actor,subject,from:subject.at,to});
const value=(f,to)=>f.projectCell({id:to}).embers;

test('Żar opt-in leaves immediate Iskra and historical default without new actions',()=>{
 const plain=core.create({seed:36,scenario,name:scenario.name});
 const withEmbers=create({seed:36,scenario,comboFactory:createEmbersPlugin});
 assert.ok(plain.actions().some(c=>c.spell==='bolt'&&c.target&&!c.to));
 assert.ok(withEmbers.actions().some(c=>c.spell==='spark'&&c.target&&!c.to));
 const ready=withEmbers.actions().filter(c=>c.spell==='bolt');
 assert.ok(ready.length>0);
 for(const a of ready){
  const preview=withEmbers.preview(a);
  assert.equal(preview.spell.name,'Żar');
  assert.equal(preview.spell.manaCost,3);
  assert.equal(preview.spell.preparationTurns,1);
  assert.equal(preview.cost,2);
  assert.ok(a.to&&!a.target);
  assert.match(withEmbers.commands(true),/Pozostawi Żar.+Może wykorzystać:/u);
  assert.doesNotMatch(withEmbers.commands(true),/\[object Object\]/u);
 }
});

test('legal text preparation shows no marker until resolution; preview and refusal are pure',()=>{
 const g=create({seed:36,scenario,comboFactory:createEmbersPlugin});
 const a=g.actions().find(x=>x.spell==='bolt'),n=g.idFor(a);
 const before=JSON.stringify([g.fact(),g.audit()]);
 assert.match(g.step('podgląd '+n),/Może wykorzystać:/u);
 assert.throws(()=>g.step('999999'),/nie jest dostępny rozkaz/);
 assert.equal(JSON.stringify([g.fact(),g.audit()]),before);
 g.step(n);
 const state=g.fact(),prep=state.events.find(x=>x.type==='spellPrepare'&&x.actor===a.actor);
 assert.ok(prep);
 assert.equal(state.cells.filter(c=>c.embers).length,0);
 assert.ok(!Object.hasOwn(prep,'target')&&!Object.hasOwn(prep,'to'));
 const present=state.units.find(u=>u.id===a.actor).magic.preparing;
 assert.ok(present&&!Object.hasOwn(present,'to')&&!Object.hasOwn(present,'target'));
});

test('a field only appears after a successful spell and cannot overwrite another caster',()=>{
 const f=createEmbersPlugin(),u=fighter('A','player'),v=fighter('B','enemy');
 assert.deepEqual(mark(f,u,'2,2',{unblocked:false}),{ok:false,entries:[]});
 assert.deepEqual(mark(f,u,'2,2',{legalCell:false}),{ok:false,entries:[]});
 assert.equal(value(f,'2,2'),undefined);
 assert.equal(mark(f,u,'2,2').ok,true);
 assert.equal(value(f,'2,2').caster,'A');
 assert.deepEqual(mark(f,v,'2,2'),{ok:false,entries:[]});
 assert.equal(mark(f,u,'3,2').ok,true);
 assert.equal(value(f,'2,2'),undefined);
 assert.equal(value(f,'3,2').caster,'A');
});

test('both sides can trigger the opposing field only by another actor’s actual push or pull',()=>{
 for(const side of ['player','enemy']){
  const f=createEmbersPlugin(),mag=fighter('M',side),opposite=side==='player'?'enemy':'player';
  const mover=fighter('X',opposite),target=fighter('T',side),to='2,1';
  assert.equal(mark(f,mag,to).ok,true);
  const counts=[], log=(type,e)=>counts.push([type,e]);
  for(const d of [event('move',mover,target,to),event('swap',mover,target,to),event('push',mag,target,to),
   {...event('pull',mover,target,to),from:to},event('pull',mover,{...target,retreated:true},to)]){
   assert.equal(f.describeDisplacement(d),null);
   assert.equal(f.onDisplace({...d,log}),null);
  }
  assert.equal(counts.length,0);
  assert.equal(value(f,to).caster,'M');
  const d=event(side==='player'?'push':'pull',mover,target,to);
  assert.deepEqual(f.describeDisplacement(d),f.describeDisplacement(d));
  assert.equal(value(f,to).caster,'M');
  assert.deepEqual(f.onDisplace({...d,log}),{power:3});
  assert.equal(counts[0][0],'embersTriggered');
  assert.equal(value(f,to),undefined);
  assert.equal(f.onDisplace({...d,log}),null);
  assert.equal(counts.length,1);
 }
});

test('two instantiations do not share field state',()=>{
 const a=createEmbersPlugin(),b=createEmbersPlugin();
 assert.equal(mark(a,fighter('M','enemy'),'2,1').ok,true);
 assert.equal(value(b,'2,1'),undefined);
 assert.equal(value(a,'2,1').side,'enemy');
});
