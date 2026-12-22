'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const corePath=path.resolve(__dirname,'../app/przy-mnie.cjs'),realRequire=createRequire(corePath);
function fixture(){
 const mod={exports:{}};
 new Function('module','require',fs.readFileSync(corePath,'utf8'))(mod,(name)=>name==='./przy-mnie-dwa-przesmyki.cjs'?{
 width:5,height:3,playerCount:1,name:'Próba końca pościgu',walls:[],setup:[['Lena','sword','B2',10],['Ewa','bow','D2',7]],noun:{Ewa:'Ewę'}
 }:realRequire(name));
 return mod.exports.create({scenario:'dwa-przesmyki',seed:36});
}
test('1 na 1: podejście usuwa ostatni legalny cios łuczniczki, także przy ostatnim rozkazie rundy',()=>{
 const g=fixture();assert(g.fact().threats.some(c=>c.actor==='Ewa'&&c.target==='Lena'&&c.ready));
 g.order(g.actions().find(c=>c.type==='move'&&c.to==='C2'));
 const f=g.fact();assert.equal(f.finish,'win');assert.equal(f.round,1);assert.equal(f.escaped,'Ewa');
 assert(!f.units.some(u=>u.id==='Ewa'));assert(!f.units.find(u=>u.id==='Lena').ready);
 assert.deepEqual(f.lastResolution.replies,['Ewa ucieka z pola.']);assert.equal(g.audit().draws.length,0);
 assert.match(g.show(),/Wygrana: żaden wróg nie pozostał na polu\.\nUciekł: Ewa\./);
});
test('1 na 1: gotowy wróg z legalnym ciosem nie ucieka',()=>{
 const g=fixture();g.order(g.actions().find(c=>c.type==='guard'));
 const f=g.fact();assert.equal(f.finish,null);assert.equal(f.escaped,undefined);
 assert.equal(f.round,2);assert.equal(g.audit().draws.length,1);assert(g.audit().events.some(e=>e.kind==='attack'&&e.actor==='Ewa'));
});
test('zamrożony wcześniej nierozstrzygnięty przebieg kończy się realną odpowiedzią i nie dobija do limitu',()=>{
 const g=realRequire('./przy-mnie.cjs').create({scenario:'dwa-przesmyki',seed:3026034510});
 for(const id of [7,17,37,15,46,2,30,50,17,37,14,56,59,57,64,70,37,75,4,77,70,79,75,77,79,75,79,75,84,89,92,87,93,98,93,59,103,49,103,104,104,105])g.step(id);
 assert.equal(g.fact().finish,'win');assert.equal(g.fact().escaped,'Sroka');
 assert.equal(g.fact().lastResolution.replies.at(-1),'Sroka ucieka z pola.');
});
