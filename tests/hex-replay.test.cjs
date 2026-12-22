'use strict';
const {test}=require('node:test'), A=require('node:assert/strict');
const {create}=require('../app/hex-core.cjs');
const {create:opening}=require('../tools/przeprawa.cjs');
const scene={width:5,height:4,units:[['A','player',2,2,'sword',20,2,19],['B','enemy',2,1,'pike',18,3,10]]};
for(const pool of ['shared','split']){
 test('hex '+pool+': bez odczytów w trakcie odtwarza 1→9 i ten sam podgląd',()=>{
  const live=opening({seed:36,pool,scenario:'heksy-85'}), replay=opening({seed:36,pool,scenario:'heksy-85'});
  live.show();live.commands(true);
  live.step('1'); live.show(); live.commands(true);
  const p=live.step('podgląd 9');
  replay.step('1'); A.equal(replay.step('podgląd 9'),p);
  live.step('9');replay.step('9');
  A.equal(replay.show(),live.show());A.equal(replay.commands(true),live.commands(true));A.deepEqual(replay.audit(),live.audit());
 });
 test('hex '+pool+': replay wykonuje krok, cofnięcie, atak i koniec kolejki',()=>{
  const live=create({seed:36,scenario:scene,pool}), replay=create({seed:36,scenario:scene,pool});
  const history=[];const initial=live.fact();
  for(const type of ['move','undo','attack','end']){
   live.show();live.commands(true);
   const c=live.actions().find(c=>c.type===type&&(type!=='move'||!c.reactions.length));A.ok(c,type);
   const id=String(live.idFor(c));
   if(type==='move'){
    const step=live.step('podgląd '+id); A.match(step,/Trasa:/);
    const before=replay.audit();A.equal(replay.step('podgląd '+id),step); A.deepEqual(replay.audit(),before);
   }
   history.push(id);live.step(id);
   if(type==='undo')A.deepEqual(live.fact(),initial);
  }
  for(const id of history)replay.step(id);
  A.equal(replay.show(),live.show());A.equal(replay.commands(true),live.commands(true));A.deepEqual(replay.audit(),live.audit());
  A.deepEqual(replay.audit().tape.map(c=>c.type),['move','undo','attack','end']);
  A(replay.audit().events.some(e=>e.type==='attack'&&e.actor==='A'&&!e.reaction));
  A(replay.audit().events.filter(e=>e.type==='turn').length>1);
 });
}
