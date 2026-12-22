'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const u=(id,side,q,r,w,sp,hp=30)=>[id,side,q,r,w,hp,0,sp];
const make=(units,extra={})=>create({seed:36,scenario:{width:10,height:7,formations:true,morale:true,magic:true,units,...extra}});
const pick=(g,type,target)=>g.actions().find(c=>c.type===type&&(!target||c.target===target));
test('nowy wróg zużywa prawdziwe PA na objazd, bez kroku na skałę',()=>{
 const units=[u('Wróg','enemy',2,2,'sword',35),u('A','player',4,2,'sword',10)];
 const newGame=make(units,{obstacles:['3,2']}),oldGame=make(units,{obstacles:['3,2'],magic:false});
 const ms=newGame.audit().events.filter(e=>e.type==='move'&&e.actor==='Wróg');
 A(ms.length>=2);A(ms.every(e=>e.to!=='3,2'));A(ms.reduce((n,e)=>n+e.cost,0)<=5);
 A(newGame.audit().events.some(e=>e.type==='attack'&&e.actor==='Wróg'));A(!oldGame.audit().events.some(e=>e.type==='move'));
});
test('wcześniej ktoś odszedł, ale bitwę magii kończy śmierć ostatniego',()=>{
 const units=[u('A','player',2,2,'sword',35),u('D','enemy',3,2,'sword',10,1),u('N','enemy',4,2,'sword',10),u('Ostatni','enemy',2,1,'sword',10,1)];
 const g=make(units,{moraleStart:{N:50}});g.order(pick(g,'attack','D'));A(g.fact().units.find(x=>x.id==='N').retreated);
 g.order(pick(g,'attack','Ostatni'));A.equal(g.fact().finish,'win');A.equal(g.fact().breakdown,null);A.deepEqual(g.fact().finishCause,{kind:'fall',actor:'Ostatni',side:'enemy'});A.match(g.show(),/Ostatni padł: Ostatni/);
});
test('śmierć towarzysza i wycofanie ostatniego są jednym, lecz końcowo odwrotem',()=>{
 const g=make([u('A','player',2,2,'sword',35),u('D','enemy',3,2,'sword',10,1),u('N','enemy',4,2,'sword',10)],{moraleStart:{N:50}});
 g.order(pick(g,'attack','D'));A.equal(g.fact().finish,'win');A.deepEqual(g.fact().finishCause,{kind:'retreat',actor:'N',side:'enemy'});
 A.equal(g.fact().breakdown.firstCause.source,'D');A.match(g.show(),/Ostatni wycofał się: N/);
});
test('legalny objazd, który najpierw oddala od celu, nie zawraca po pojedynczym kroku',()=>{
 const g=make([u('MagP','player',1,2,'dagger',80),u('Obchodzący','enemy',4,2,'dagger',55),u('MagE','enemy',9,6,'dagger',5)],{obstacles:['3,2','3,3','4,1'],mages:{MagP:{},MagE:{}}});
 for(let i=0;i<4;i++)g.order(pick(g,'end'));
 const events=g.audit().events;
 const movement=events.filter(e=>e.type==='move'&&e.actor==='Obchodzący');
 A(movement.length>0);
 A(movement.every(e=>!['3,2','3,3','4,1'].includes(e.to)));
 A(events.some(e=>e.type==='attack'&&e.actor==='Obchodzący'));
 A(!movement.some((e,i)=>i>0&&movement[i-1].from===e.to&&movement[i-1].to===e.from));
 let budget=0;
 for(const e of events){if(e.type==='turn'&&e.actor==='Obchodzący')budget=0;if(e.type==='move'&&e.actor==='Obchodzący'){budget+=e.cost;A(budget<=5);}}
});
