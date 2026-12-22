'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const scene={width:8,height:6,units:[['Ira','player',4,2,'sword',25,0,20],['Kuna','enemy',1,2,'pike',25,0,30],['Wit','enemy',7,5,'sword',25,0,5]]};
const M=(g,to)=>g.actions().find(c=>c.type==='move'&&c.to===to);
const unit=(g,id)=>g.fact().units.find(u=>u.id===id);
for(const [seed,outcome] of [[36,'hit'],[991,'graze'],[1559,'miss']])test('wejście w nastawioną włócznię: '+outcome,()=>{
 const g=create({seed,scenario:{...scene,formations:true}});
 A(g.audit().events.some(e=>e.type==='brace'&&e.actor==='Kuna'));A.equal(g.fact().active,'Ira');
 const c=M(g,'3,2'),before=g.audit();
 A(c.reactions.some(r=>r.actor==='Kuna'&&r.kind==='entry'));
 const p=g.preview(c);A.equal(p.irreversible,true);A.match(g.previewText(c),/Kuna \(wejście\)/);A.deepEqual(g.audit(),before);
 g.order(c);A.equal(unit(g,'Ira').at,'3,2');A.equal(unit(g,'Ira').moveStopped,outcome==='hit');
 A.equal(g.fact().undoable,false);A.equal(g.audit().events.find(e=>e.kind==='entry').outcome,outcome);
});
test('bez podejścia wygasa i jest opisane; stara scena nie uruchamia wyjątku',()=>{
 const g=create({scenario:{...scene,formations:true}});for(let i=0;i<8&&!g.fact().finish&&!g.audit().events.some(e=>e.type==='braceExpired');i++)g.order(g.actions().find(c=>c.type==='end'));
 const e=g.audit().events.find(e=>e.type==='braceExpired');A(e);A.equal(e.used,false);A.match(g.explain(e),/bez ciosu/);
 const old=create({scenario:scene});A(!old.audit().events.some(e=>e.type==='brace'||e.type==='braceExpired'));A(!old.fact().cells.some(c=>'obstacle'in c));
});
