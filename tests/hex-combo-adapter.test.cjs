'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const u=(id,side,q,r,w='',speed=10)=>[id,side,q,r,w||'sword',30,0,speed];
const setup=(units,extra={})=>({width:10,height:7,formations:true,magic:true,morale:true,units,...extra});
const find=(g,kind,to)=>g.actions().find(c=>c.type===kind&&(to===undefined||c.to===to));
const step=(g,kind,to)=>{const c=find(g,kind,to);A.ok(c);g.step(g.idFor(c));};
test('hook niewymagany; caller z włączoną nazwą ale bez factory jest zgodny z normalną bitwą',()=>{
 const units=[u('M','player',2,2,'dagger',100),u('E','enemy',4,2,'sword',5)],base=setup(units,{mages:{M:{}}});
 const a=create({scenario:base,comboFactory:()=>{throw Error('unexpected factory');}}),b=create({scenario:{...base,magicCombo:'none'}});
 for(let i=0;i<6&&!a.fact().finish;i++){
  A.deepEqual(a.fact(),b.fact());A.equal(a.show(),b.show());A.deepEqual(a.audit(),b.audit());
  const c=find(a,'cast')??find(a,'attack')??find(a,'end');a.step(a.idFor(c));b.step(b.idFor(c));
 }
 A.deepEqual(a.audit(),b.audit());
});
test('cel komórkowy jest walidowany i prywatny do release; marker i przekraczanie tylko po zdarzeniu',()=>{
 let mark=false;
 const scenario=setup([u('M','player',2,2,'dagger',100),u('A','player',2,3,'sword',30),u('E','enemy',9,6,'sword',7)],{mages:{M:{}},obstacles:['3,2'],magicCombo:'bridge-test'});
 const g=create({scenario,comboFactory:()=>({
  spells:{cross:{name:'Most',cost:2,manaCost:3,range:4,preparationTurns:1,cooldownTurns:2,cellTarget:true}},
  cellOptions:()=>[{spell:'cross',to:'3,2'},{spell:'cross',to:'3,2'},{spell:'cross',to:'99,2'}],
  cellLegal:({to})=>to==='3,2',
  onSpell:()=>mark=true,projectCell:c=>mark&&c.id==='3,2'?{bridge:{expiresAt:50}}:null,
  movementPassable:({cell})=>mark&&cell.id==='3,2'
 })});
 const a=g.audit(),f=g.fact();
 A.equal(g.actions().filter(c=>c.spell==='cross').length,1);
 A.ok(!find(g,'move','3,2'));A.equal(g.preview(find(g,'prepare','3,2')).spell.manaCost,3);
 A.deepEqual(g.audit(),a);A.deepEqual(g.fact(),f);
 step(g,'prepare','3,2');A.equal(g.fact().units.find(u=>u.id==='M').magic.mana,2);A.ok(!g.fact().cells.find(c=>c.id==='3,2').bridge);
 A.ok(!('to' in g.fact().units.find(u=>u.id==='M').magic.preparing));
 for(let i=0;i<8&&!mark;i++)step(g,'end');
 A.ok(mark);A.ok(find(g,'move','3,2'));
});
test('hook skutku działa tylko po rzeczywistym pchnięciu lub haku; śmierć rozlicza rdzeń',()=>{
 for(const blocked of [true,false]){
  let calls=0;
  const scenario=setup([u('A','player',2,2,'hammer',100),u('E','enemy',3,2,'sword',5)],{obstacles:blocked?['4,2']:[],magicCombo:'impact-test'});
  const g=create({scenario,comboFactory:()=>({
    describeDisplacement:()=>({power:40}),onDisplace:()=>{calls++;return {power:40};}
  })});
  const a=g.audit(),command=find(g,'push','4,2');
  A.equal(Boolean(g.preview(command).effect.combo),!blocked);A.deepEqual(g.audit(),a);A.equal(calls,0);
  step(g,'push','4,2');A.equal(calls,Number(!blocked));
  if(!blocked)A.deepEqual(g.fact().finishCause,{kind:'fall',actor:'E',side:'enemy'});
 }
});

test('Cofnij przywraca stan mutującego onMove, PA, pozycję i dziennik; krok da się powtórzyć',()=>{
 const scenario=setup([u('A','player',2,2,'sword',100),u('E','enemy',9,6,'sword',5)],{obstacles:['3,2'],magicCombo:'crossing-test'});
 const g=create({scenario,comboFactory:()=>{
  const state={cell:{crossing:true}};
  return {
   projectCell:c=>c.id==='3,2'?state.cell:null,
   movementPassable:({cell})=>cell.id==='3,2'&&state.cell.crossing,
   snapshot:()=>state,
   restore:s=>{state.cell.crossing=s.cell.crossing;},
   onMove:({u,to,log})=>{if(to==='3,2'){state.cell.crossing=false;log('crossingUsed',{actor:u.id,to});}}
  };
 }});
 const before=g.fact(),prior=g.audit(),certain=find(g,'move','3,2'),id=g.idFor(certain);
 step(g,'move','3,2');A.ok(g.audit().events.some(e=>e.type==='crossingUsed'));
 A.equal(g.fact().cells.find(c=>c.id==='3,2').crossing,false);
 step(g,'undo');
 A.deepEqual(g.fact(),before);A.deepEqual(g.audit().events,prior.events);A.deepEqual(g.audit().draws,prior.draws);
 A.equal(g.idFor(find(g,'move','3,2')),id);
 step(g,'move','3,2');A.equal(g.fact().cells.find(c=>c.id==='3,2').crossing,false);
});
test('kontrakt odrzuca hook kroku bez odtwarzania, ale zwykły krok bez adaptera nadal da się cofnąć',()=>{
 const scenario=setup([u('A','player',2,2,'sword',100),u('E','enemy',9,6,'sword',5)],{magicCombo:'crossing-test'});
 A.throws(()=>create({scenario,comboFactory:()=>({onMove(){}})}),/snapshot i restore/);
 const g=create({scenario});const before=g.fact();
 step(g,'move','3,2');A.ok(find(g,'undo'));step(g,'undo');A.deepEqual(g.fact(),before);
});
