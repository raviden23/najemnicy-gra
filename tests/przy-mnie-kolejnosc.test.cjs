'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../app/przy-mnie.cjs');
const {timing,turnText}=require('../app/przy-mnie-kolejnosc.cjs');

const names=p=>p.units.filter(u=>u.side==='enemy'&&u.ready&&u.hp>0).map(u=>u.id);
const setup=['mala','dwa-przesmyki'];
const checkReady=p=>{
 const line=turnText(p).before;
 assert.equal(line,names(p).length?'W rundzie '+p.round+' mogą jeszcze działać: '+names(p).join(', ')+'.':
  'W rundzie '+p.round+' nie ma już gotowych wrogów.');
 return line;
};
for(const scenario of setup)test(scenario+': faktyczna jedna odpowiedź i wszystkie odpowiedzi, gdy kończy się runda',()=>{
 const g=create({scenario,seed:36});
 const first=g.fact();
 assert(first.units.some(u=>u.side==='enemy'&&!first.threats.some(c=>c.actor===u.id)));
 assert(g.show().includes(timing)&&g.show().includes(checkReady(first)));
 assert.deepEqual(turnText(first).after,[]);
 let single=false,multi=false,steps=0;
 while(g.fact().round===1&&!g.fact().finish){
  const before=g.fact(),cmd=g.actions().find(c=>c.type==='guard'),oldEvents=g.audit().events.length;
  assert(cmd);g.step(g.idFor(cmd));steps++;
  const after=g.fact(),[own,...responses]=g.audit().events.slice(oldEvents);
  assert.equal(own.actor,cmd.actor);
  assert(responses.every(e=>after.units.find(u=>u.id===e.actor)?.side==='enemy'));
  assert.deepEqual(after.lastResolution,{round:before.round,own:own.text,replies:responses.map(e=>e.text)});
  for(const line of turnText(after).after)assert(g.show().split('\n').includes(line));
  if(!after.finish){
   const line=checkReady(after);
   assert(g.show().includes(line));
   if(after.round===before.round)for(const e of responses)assert(!names(after).includes(e.actor));
  }
  if(responses.length===1)single=true;
  if(responses.length>1){
   assert.equal(after.round,before.round+1);
   assert(turnText(after).after[0].includes('runda '+before.round));
   assert(turnText(after).before.includes('rundzie '+after.round));multi=true;
  }
  const exact=[g.show(),g.commands(true),g.audit()];
  assert.throws(()=>g.step('999999'),/dostępny rozkaz/);
  assert.deepEqual([g.show(),g.commands(true),g.audit()],exact);
 }
 assert(steps>1&&single&&multi);
});
