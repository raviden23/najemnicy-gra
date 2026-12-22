'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const u=(id,side,q,r,w,sp)=>[id,side,q,r,w,30,0,sp];
const P=(id,...a)=>u(id,'player',...a), E=(id,...a)=>u(id,'enemy',...a);
const scenario=(units,mages,equipment={})=>({width:10,height:7,formations:true,morale:true,magic:true,units,mages,equipment});
const pick=(g,type,target)=>g.actions().find(c=>c.type===type&&(!target||c.target===target));
const who=(g,id)=>g.fact().units.find(u=>u.id===id);
test('tarcza swoja lub obca blokuje ten sam pocisk; w podglądzie nie ma kosztu ani rzutu',()=>{
 for(const guard of ['player','enemy']){
  const g=create({scenario:scenario([P('A',1,2,'dagger',35),u('T',guard,2,2,'sword',20),E('B',3,2,'sword',10)],{A:{manaMax:5}},{T:{shield:true}})});
  const c=pick(g,'cast','B'),before=g.fact(),audit=g.audit();
  A.deepEqual(g.preview(c).spell.blockedBy,{type:'shield',id:'T',at:'2,2'});
  A.deepEqual(g.fact(),before);A.deepEqual(g.audit(),audit);
  g.order(c);A.equal(who(g,'A').magic.mana,4);A.equal(who(g,'B').hp,30);
  A.equal(g.audit().draws.length,0);A.equal(g.audit().events.find(e=>e.type==='spellBlocked').blocker,'T');
 }
});
test('mocny pocisk czeka na prawdziwą aktywację przeciwnika, przed nią cel pozostaje prywatny',()=>{
 const g=create({scenario:scenario([P('A',1,2,'dagger',100),E('B',4,2,'sword',5),E('F',8,5,'sword',5)],{A:{manaMax:5}})});
 const c=pick(g,'prepare','B');A.equal(g.preview(c).spell.preparationTurns,1);g.order(c);
 let count=0;while(!g.audit().events.some(e=>e.type==='spellCast')&&!g.fact().finish&&count++<10)g.order(pick(g,'end'));
 const ev=g.audit().events, j=ev.findIndex(e=>e.type==='spellPrepare'),k=ev.findIndex(e=>e.type==='spellCast');
 A(j>=0&&k>j);A(!Object.hasOwn(ev[j],'target'));A(ev.slice(j,k).some(e=>e.type==='turn'&&e.actor==='B'));
 A.equal(ev[k].target,'B');A.equal(ev[k].hpLoss,5);
});
test('wróg przygotowuje się, a dopiero skuteczne przesunięcie go przerywa',()=>{
 const units=[E('Mag',3,2,'dagger',80),E('Inny',8,5,'sword',5),P('A',2,2,'hammer',55)];
 for(const blocked of [false,true]){
  const g=create({scenario:{...scenario(units,{Mag:{manaMax:5}}),obstacles:blocked?['4,2']:[]}});
  const p=who(g,'Mag').magic.preparing;A.equal(p.range,4);A(!Object.hasOwn(p,'target'));A(!Object.hasOwn(g.audit().events.find(e=>e.type==='spellPrepare'),'target'));
  g.order(pick(g,'push','Mag'));A.equal(who(g,'Mag').magic.preparing===null,!blocked);
  A.equal(g.audit().events.some(e=>e.type==='spellInterrupted'&&e.reason==='displacement'),!blocked);
 }
});
test('bez flagi magia nie istnieje w menu, stanie ani podglądzie',()=>{
 const g=create({scenario:{...scenario([P('A',1,2,'dagger',35),E('B',3,2,'sword',10)],{A:{manaMax:5}}),magic:false}});
 A(!Object.hasOwn(who(g,'A'),'magic'));A(!g.actions().some(c=>c.spell));A(!g.fact().events.some(e=>e.type.startsWith('spell')));
});
test('mana odnawia się co dwie własne aktywacje, przed chwilą gotowości nie ma czaru',()=>{
 const g=create({scenario:scenario([P('A',1,2,'dagger',100),P('S',0,1,'pike',15),E('B',4,2,'sword',6),E('F',8,5,'sword',5)],{A:{manaMax:5}})});
 g.order(pick(g,'prepare','B'));A.equal(who(g,'A').magic.mana,2);
 for(let i=0;i<20&&g.fact().active!=='A'&&!g.fact().finish;i++)g.order(pick(g,'end'));
 A.equal(g.fact().active,'A');A.equal(who(g,'A').magic.mana,2);A.equal(who(g,'A').magic.cooldownLeft,1);A(!g.actions().some(c=>c.spell));
 g.order(pick(g,'end'));
 for(let i=0;i<20&&g.fact().active!=='A'&&!g.fact().finish;i++)g.order(pick(g,'end'));
 A.equal(g.fact().active,'A');A.equal(who(g,'A').magic.cooldownLeft,0);A.equal(who(g,'A').magic.mana,3);
 A(g.actions().some(c=>c.spell==='spark'));
});
test('śmiertelna kolizja bez zmiany pola anuluje oczekujący pocisk bez ujawnienia jego celu',()=>{
 const dead=E('Mag',3,2,'dagger',80);dead[5]=1;
 const g=create({scenario:{...scenario([dead,E('Inny',8,5,'sword',5),P('A',2,2,'hammer',55)],{Mag:{manaMax:5}}),obstacles:['4,2']}});
 A(who(g,'Mag').magic.preparing);g.order(pick(g,'push','Mag'));
 A.equal(who(g,'Mag').at,'3,2');A.equal(who(g,'Mag').hp,0);A.equal(who(g,'Mag').magic.preparing,null);
 const ev=g.audit().events.filter(e=>e.type==='spellInterrupted'&&e.actor==='Mag');
 A.equal(ev.length,1);A.equal(ev[0].reason,'fallen');A(!Object.hasOwn(ev[0],'target'));
});
test('żywe wycofanie maga anuluje przygotowanie, nie oznacza zgonu',()=>{
 const target=E('Cel',3,3,'sword',8);target[5]=1;
 const g=create({scenario:{...scenario([E('Mag',3,2,'dagger',80),target,E('Inny',8,5,'sword',5),P('A',2,3,'sword',55)],{Mag:{manaMax:5}}),moraleStart:{Mag:40}}});
 A(who(g,'Mag').magic.preparing);g.order(pick(g,'attack','Cel'));
 A(who(g,'Mag').retreated);A.equal(who(g,'Mag').hp,30);A.equal(who(g,'Mag').magic.preparing,null);
 const ev=g.audit().events.find(e=>e.type==='spellInterrupted'&&e.actor==='Mag');
 A.equal(ev?.reason,'retreated');A(!Object.hasOwn(ev,'target'));
});