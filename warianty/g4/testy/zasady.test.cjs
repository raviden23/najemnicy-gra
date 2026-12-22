'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {A,F,escort,start,person,onlyReady,order,guard}=require('./przybory.cjs');

test('a: bez osłony przy żywym wrogu rodzina nie rusza się na końcu rundy',()=>{
  let b=start();
  person(b,'ira').at='B3'; // sąsiedztwo bez rozkazu to nie osłona.
  onlyReady(b,'miran');person(b,'miran').at='A1';
  assert(!escort.nearGroups(b,person(b,'miran')).includes(1));
  assert(F.standing(b,'enemy').length>0);
  assert(escort.preview(b).find(g=>g.no===1).choices.some(c=>c.reason==='escort'));
  b=guard(b,'miran');
  assert.equal(b.round,2);
  assert.equal(b.convoy.families.find(g=>g.no===1).at,'B4');
  assert(b.feed.some(e=>e.round===1&&e.type==='familyWait'&&e.no===1));
});
test('b: osłona zużywa cios i pozwala osłoniętej grupie zrobić krok w tej rundzie',()=>{
  let b=start();
  person(b,'ira').at='B3';person(b,'foe:0').at='A3';
  person(b,'lena').at='A6';onlyReady(b,'ira','lena');
  assert(A.legal(b).some(c=>c.type==='attack'&&c.actor==='ira'&&c.target==='foe:0'));
  assert(escort.nearGroups(b,person(b,'ira')).includes(1));
  b=guard(b,'ira');
  assert.equal(b.round,1);
  assert.equal(person(b,'ira').ready,false);
  assert(!A.legal(b).some(c=>c.actor==='ira'&&c.type==='attack'));
  assert.throws(()=>A.dispatch(b,{type:'attack',actor:'ira',target:'foe:0'}),{code:'BATTLE_ORDER'});
  b=guard(b,'lena');
  assert.equal(b.round,2);
  const event=b.feed.find(e=>e.type==='familyStep'&&e.no===1);
  assert.equal(event?.round,1);
  assert.equal(event.from,'B4');assert.notEqual(event.to,'B4');
  assert(event.escort.includes('ira'));
});
test('c: istniejący rabuś z rezerwy wchodzi dopiero w rundzie 4',()=>{
  let b=start();
  assert.equal(escort.reserve(b)?.round,4);
  while(b.round<4){
    assert(!b.units.some(u=>u.fordReserve));
    assert(!b.feed.some(e=>e.type==='fordReserve'));
    b=guard(b);
  }
  const events=b.feed.filter(e=>e.type==='fordReserve');
  assert.equal(events.length,1);assert.equal(events[0].round,4);
  assert.equal(person(b,events[0].actor).fordReserve,true);
  assert.equal(escort.reserve(b),null);
});
test('d: odejście od stojącego obok wroga odbiera cios mimo celu w zasięgu',()=>{
  let b=start();
  person(b,'lena').at='B3';person(b,'ira').at='B2';
  person(b,'foe:0').at='A3';person(b,'foe:1').at='E3';
  assert(F.tied(b,person(b,'lena')));
  const cmd=A.legal(b).find(x=>x.actor==='lena'&&x.type==='move'&&x.to==='C3');
  assert(cmd,'kontrolowana legalna droga B3–C3 poza stykiem');
  assert.equal(A.preview(b,cmd).breakAway,true);
  b=A.dispatch(b,cmd);
  assert.equal(b.active,'lena');assert.equal(b.fordWithdrawal,true);
  assert(F.reach(person(b,'lena'),'C3','E3'));
  assert(!A.legal(b).some(c=>c.type==='attack'&&c.actor==='lena'));
  assert(A.legal(b).some(c=>c.type==='guard'&&c.actor==='lena'));
});
