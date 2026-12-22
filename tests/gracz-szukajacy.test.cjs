'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {loadG4}=require('../tools/przeprawa-runtime.cjs');
const {publicView}=require('../tools/pomiar-g4.cjs');
const {plan4}=require('../tools/pomiar-g4-decyzje.cjs');
const {engine,start,play,chooseActivation,forkBattle,searchSeed}=require('../tools/gracz-szukajacy.cjs');

const load=loadG4(), e=engine(load), order=['lena','miran','ira'];
function lastGroup(){
  const b=start(load,e,36,order).battle;
  b.round=8;b.progress.done=2;b.convoy.reserveUnit=null;
  b.convoy.families=[{no:1,at:'F6',done:true},{no:2,at:'F5',done:true},{no:3,at:'E3',done:false}];
  b.units=b.units.filter(x=>x.id!=='foe:1');
  const at={lena:'E4',miran:'B5',ira:'C5','foe:0':'D4'};
  for(const u of b.units){u.at=at[u.id];u.ready=u.id==='lena';}
  return b;
}
test('a: zmiana tajnego ziarna i getter-pułapka nie zmieniają decyzji w trzech stanach z wyborem',()=>{
  const startA=start(load,e,36,order).battle;
  const startB=start(load,e,1930174656,['lena','miran','nera']).battle;
  for(const [b,crew] of [[startA,order],[startB,['lena','miran','nera']],[lastGroup(),order]]){
    assert(e.A.legal(b).filter(c=>c.actor).length>1);
    const baseline=chooseActivation(e,b,crew);
    assert.deepEqual(chooseActivation(e,forkBattle(b,2716087445),crew),baseline);
    const noRead={...b};
    Object.defineProperty(noRead,'seed',{enumerable:true,get(){throw Error('Odczyt realnego RNG w planie');}});
    assert.deepEqual(chooseActivation(e,noRead,crew),baseline);
  }
});

test('b: ten sam jawny generator szukającego daje te same rozkazy w dwóch różnych startach',()=>{
  for(const seed of [1930174656,3085202694]){
    const initial=start(load,e,seed,order), snapshot=structuredClone(initial);
    const first=play(e,initial,order,{seed:searchSeed});
    const second=play(e,start(load,e,seed,order),order,{seed:searchSeed});
    assert.deepEqual(first.orders,second.orders);
    assert.equal(first.win,second.win);
    assert.deepEqual(initial,snapshot,'Czyste dogrywki nie zapisują zmian do prawdziwego stanu.');
  }
});

test('c: w R8 Lena osłania ostatnią rodzinę z E3 do brzegu, gdy cios w stojącego rabusia traci tę rundę',()=>{
  const b=lastGroup(), v=publicView(e,b,order), naive=plan4(v);
  assert.equal(naive.action.type,'attack');
  assert.equal(naive.action.target,'foe:0');
  assert.equal(e.A.dispatch(b,naive.action).progress.done,2);
  const seq=chooseActivation(e,b,order);
  assert.equal(seq.at(-1).type,'guard');
  const after=seq.reduce((state,c)=>e.A.dispatch(state,c),b);
  assert.equal(after.progress.done,3);
  assert.equal(after.outcome,'win');
  assert(after.convoy.last.some(x=>x.type==='familyCross'&&x.no===3));
});
