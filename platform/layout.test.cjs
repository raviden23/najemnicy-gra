'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),D=require('./layout.cjs');
const p=(deck,kind,x,y,rot=0,op='build')=>D.propose(deck,{type:'deck',kind,x,y,rot,op});
test('H1b: first charter is spent once; the central drive and other rooms cannot be built over',()=>{
 const d=D.initial(),a=p(d,'still',1,0);
 assert.deepEqual(a.cost,{gold:0,hours:0});assert.deepEqual(d,D.initial());
 assert.deepEqual(a.effect.active,['still']);assert.equal(a.effect.mass,6);
 assert.throws(()=>p(a.deck,'still',2,2),{code:'DECK_DUPLICATE'});
 assert.throws(()=>p(a.deck,'forge',0,0),{code:'DECK_OVERLAP'});
 assert.throws(()=>p(a.deck,'forge',0,1),{code:'DECK_HEART'});
 assert.throws(()=>p(a.deck,'forge',0,2,1),{code:'DECK_EDGE'});
 const moved=p(a.deck,'still',0,0,1,'shift');
 assert.equal(moved.effect.surcharge,1);assert.deepEqual(moved.effect.active,[]);
 const scrap=p(moved.deck,'still',0,0,0,'remove');
 assert.equal(scrap.deck.charter,false);assert.equal(p(scrap.deck,'forge',1,0).cost.gold,8);
 assert.equal(D.valid({...moved.deck,charter:true}),false);
 assert.equal(D.valid({...moved.deck,modules:[{kind:'constructor',x:1,y:0,rot:0}]}),false);
});
test('H1b: every pair of modules can run together, but no triple; orientation and balance influence options',()=>{
 const all=(base,kind)=>{
  const ways=[];
  for(let x=0;x<5;x++)for(let y=0;y<3;y++)for(const rot of [0,1]){
   try{ways.push(p(base,kind,x,y,rot));}catch(e){assert.match(e.code,/^DECK_(EDGE|HEART|OVERLAP)$/);}
  }
  return ways;
 };
 const ready=(base,kind)=>all(base,kind).filter(z=>z.effect.active.includes(kind));
 const kinds=['still','forge','yard'];
 let triples=0;
 for(const a of kinds){
  const one=ready(D.initial(),a);
  assert.equal(new Set(one.map(z=>z.deck.modules[0].rot)).size,2);
  assert.equal(new Set(one.map(z=>z.effect.surcharge)).size,2);
  for(const b of kinds.filter(k=>k!==a)){
   const pairs=one.flatMap(z=>ready(z.deck,b));assert.ok(pairs.some(z=>!z.effect.surcharge));
   const third=kinds.find(k=>k!==a&&k!==b);
   for(const z of pairs)for(const q of all(z.deck,third)){
    triples++;
    assert.equal(q.effect.active.length,2);
   }
  }
 }
 assert.ok(triples>0);
});

