'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {A,F,escort,start,person,onlyReady,guard}=require('./przybory.cjs');
function toWave() {
  let b=start();
  while(b.round<4)b=guard(b);
  assert(b.feed.some(e=>e.type==='fordReserve'&&e.round===4));
  return b;
}
function arranged() {
  const b=toWave();
  b.progress.done=0;
  b.convoy.families=[1,2,3].map(no=>({no,at:'C3',done:false}));
  for(const u of b.units.filter(u=>u.side==='enemy')){u.hp=0;u.ready=false;}
  return b;
}
test('e: po ostatnim ciosie i rezerwie gra przeprowadza rodziny bez osłony i przewija',()=>{
  const b=arranged(),lena=person(b,'lena'),foe=b.units.find(u=>u.fordReserve);
  lena.at='B4';foe.at='C4';foe.hp=1;foe.equipment.durability=0;
  assert.equal(escort.safePassage(b),false);
  assert(F.standing(b,'player').filter(u=>u.ready).length>=2);
  assert(escort.preview(b).find(g=>g.no===1).choices.some(c=>c.reason==='escort'));
  const strike=A.legal(b).find(c=>c.type==='attack'&&c.actor==='lena'&&c.target===foe.id);
  assert(strike);
  const win=A.attackBranches(b,strike).find(x=>x.hit==='full')?.b;
  assert(win,'sprawdzona warunkowa gałąź pełnego ciosu, bez wymuszania kości');
  assert.equal(win.outcome,'win');assert(win.round>b.round);
  assert.deepEqual(win.convoy.clear,{start:4,clocked:0,cleared:3});
  assert.equal(A.result(win).fordSummary.cleared,3);
  assert(win.feed.filter(e=>e.type==='familyCross').length===3);
  assert(win.feed.every(e=>e.escort===undefined||e.round<4||e.escort.length===0));
  assert.equal(b.round,4);assert(!b.outcome);
});
test('f: po rezerwie rodziny idą same, ale przy powalonym ratunek pozostaje dostępny',()=>{
  let b=arranged();
  const ira=person(b,'ira');ira.at='B5';ira.hp=0;ira.ready=false;
  person(b,'miran').at='A1';
  person(b,'lena').at='B4';onlyReady(b,'miran');
  const next=escort.preview(b).find(g=>g.no===1).choices.find(c=>!c.reason)?.at;
  assert(next,'krok bez osłony po wejściu rezerwy');
  b=guard(b,'miran');
  assert.equal(b.round,5);assert(!b.outcome);assert(!b.convoy.clear);
  assert.equal(b.convoy.families.find(x=>x.no===1).at,next);
  assert(b.feed.some(e=>e.round===4&&e.type==='familyStep'&&e.no===1&&e.escort.length===0));
  const rescue=A.legal(b).find(c=>c.type==='rescue'&&c.actor==='lena'&&c.target==='ira');
  assert(rescue);
  const event=b.feed.find(e=>e.round===4&&e.type==='familyStep'&&e.no===1);
  assert(!Object.hasOwn(event,'actor'),'samodzielny marsz nie ma aktora');
  assert.deepEqual(JSON.parse(JSON.stringify(event)),event,'zapis wydarzenia przeżywa naturalną kopię JSON');
  const prefix=b.feed.slice(),nextState=A.dispatch(b,rescue);
  assert.deepEqual(nextState.feed.slice(0,prefix.length),prefix,'wieść o marszu nie może wskrzesić starszego ciosu w tej samej taśmie');
});
test('g: pusta plansza przed wejściem rezerwy nie znosi osłony',()=>{
  let b=start();
  for(const e of b.units.filter(u=>u.side==='enemy')){e.hp=0;e.ready=false;}
  person(b,'miran').at='A1';onlyReady(b,'miran');
  assert(escort.reserve(b));assert.equal(escort.safePassage(b),false);
  b=guard(b,'miran');
  assert.equal(b.round,2);assert(!b.outcome);assert(!b.convoy.clear);
  assert.equal(b.convoy.families.find(x=>x.no===1).at,'B4');
  assert(b.feed.some(e=>e.round===1&&e.no===1&&e.type==='familyWait'));
});
