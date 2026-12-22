'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const core=path.resolve(__dirname,'../app/przy-mnie.cjs');
const order=require('../app/przy-mnie-kolejnosc.cjs');
function fixture(setup){
 const module={exports:{}};
 const localRequire=id=>{
  if(id==='./przy-mnie-kolejnosc.cjs')return order;
  if(id==='./przy-mnie-dwa-przesmyki.cjs')return {
   width:8,height:6,playerCount:setup.length-1,name:'Próba końca',walls:[],setup,noun:{}
  };
  throw new Error('Nieoczekiwany moduł '+id);
 };
 vm.runInThisContext('(function(require,module){'+fs.readFileSync(core,'utf8')+'\n})',{filename:core})(localRequire,module);
 return module.exports.create({scenario:'ogien',seed:36});
}
function ira(g,type,to){
 const cmd=g.actions().find(c=>c.actor==='Ira'&&c.type===type&&c.to===to);
 assert.ok(cmd);
 g.step(g.idFor(cmd));
}
test('ostatni łucznik bez legalnego strzału ani zapłonu ucieka w chwili odpowiedzi',()=>{
 const g=fixture([['Ira','pike','C2',9],['Ruda','bow','D2',6]]);
 ira(g,'guard');
 const {events,draws,finish}=g.audit();
 assert.equal(finish,'win');
 assert.deepEqual(events.map(e=>e.kind),['guard','flee']);
 assert.equal(events.at(-1).actor,'Ruda');
 assert.equal(g.fact().units.some(u=>u.id==='Ruda'),false);
 assert.equal(draws.length,0);
});
test('legalny zapłon ostatniego wroga bez zwykłego ciosu pozostaje realną odpowiedzią',()=>{
 const g=fixture([['Ira','pike','C2',9],['Lena','shield','D2',2],['Sroka','caster','F2',6]]);
 ira(g,'oil','D2');
 const {events,draws,finish}=g.audit();
 assert.equal(finish,null);
 assert.deepEqual(events.map(e=>e.kind),['oil','ignite','fire']);
 assert.equal(events[1].actor,'Sroka');
 assert.equal(events[2].target,'Lena');
 assert.equal(g.fact().units.find(u=>u.id==='Lena').hp,0);
 assert.equal(draws.length,0);
});
