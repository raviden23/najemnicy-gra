'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {decide}=require('../tools/pomiar-g4d-plan.cjs');
const {project,runOne,stable,losChange,exactSign,entry,initMeasured,outcomes,compare}=require('../tools/pomiar-g4d-pary.cjs');
const {loadG4}=require('../tools/przeprawa-runtime.cjs');
const a=require('../tools/pomiar-g4-pary-adapter.cjs');
const low={direct:0,reachable:0,downed:false,availableCover:0};
const high={direct:2,reachable:1,downed:true,availableCover:0};
const family={slack:0,bank:true,forward:1};
const opt=(id,type,extra={})=>({id,type,actor:id,risk:low,...extra});
const lead=opt('l','lead',{family,delay:'end-round'});
const weak=opt('a','attack',{attack:{kill:0,damage:0,clear:0,removeThreat:0,last:false}});
const strong=opt('k','attack',{attack:{kill:100,damage:6,clear:100,removeThreat:100,last:true}});
const cover=opt('c','coverAlly',{cover:{live:true,redirect:1,protectedDown:true,downedRisk:false,family}});
const choose=(kind,...options)=>decide({fallback:options.at(-1).id,options,guides:[]},kind);
test('Plan odróżnia pilny bezpieczny krok od odsłonięcia i ratunku',()=>{
 assert.equal(choose('wazenie',lead,weak),'l');
 assert.equal(choose('wazenie',{...lead,risk:high},strong),'k');
 assert.equal(choose('wazenie',{...lead,risk:high},opt('r','rescue')),'r');
 assert.equal(choose('wazenie',{...lead,risk:high,delay:'next-round'},weak),'a');
 assert.equal(choose('wazenie',weak,{...lead,id:'m',actor:'zed'},lead),'l');
});
test('Oba odruchy znają prowadzenie; osłona musi mieć osiągalny cel',()=>{
 assert.equal(choose('prowadzenie',cover,lead),'l');
 assert.equal(choose('prowadzenie-oslona',cover,lead),'c');
 assert.equal(choose('prowadzenie-oslona',{...cover,cover:{...cover.cover,redirect:0}},lead),'l');
});
test('Podgląd ignoruje seed, kontrast kontrolny zachowuje kolejność kości',()=>{
 const load=loadG4(),H=load('../battle/busy-hands.cjs'),e={...a.engine(load),H};
 const order=['lena','miran','ira'],g=a.setup(load,e,1930174656,order);
 if(!H.active(g.battle))g.battle=H.start(g.battle);
 const flags={legacyTiming:typeof H.leadTiming!=='function'};
 const first=project(e,g.battle,order,flags).public;
 const second=project(e,{...g.battle,get seed(){throw Error('Podgląd nie może czytać seeda');}},order,flags).public;
 assert.deepEqual(first,second);
 const rolls=3480686320, names=['P4','R0','wazenie','prowadzenie','prowadzenie-oslona','prowadzenie-pozno'];
 const rows=names.map(p=>runOne(e,g,order,rolls,p,flags));
 const n=Math.min(...rows.map(x=>x.rollTrace.length));
 assert(n>0);
 for(const x of rows)assert.deepEqual(x.rollTrace.slice(0,n),rows[0].rollTrace.slice(0,n));
 assert(rows[2].lead>0);
 assert(rows[3].lead>0);
 assert(rows[4].lead>0);
});
test('LOS to komplet czterech wygranych; znak liczy tylko nieremisowe pakiety',()=>{
 const names=['P4','R0','wazenie','prowadzenie','prowadzenie-oslona','prowadzenie-pozno'];
 const rows=[1,2,3,4].map(stream=>({seed:3085202694,crew:'K1',stream,
  plans:Object.fromEntries(names.map(p=>[p,{win:p==='wazenie'||stream<4}]))}));
 const summaries=stable(rows);
 assert.deepEqual(summaries.wazenie,['3085202694/K1']);
 assert.deepEqual(summaries.P4,[]);
 assert.throws(()=>stable([...rows,rows[0]]),/Powtórzony/);
 assert.equal(losChange(summaries).wazenie.lost.length,5);
 assert.deepEqual(exactSign(4,0),{n:4,p:0.125});
 assert.deepEqual(exactSign(0,0),{n:0,p:1});
});

test('Bramka sprawdza realną bitwę, nie wrapper, i nie pozwala zastąpić produkcyjnego wejścia',()=>{
 const H={active:b=>!!b.hands,start:b=>({...b,hands:{guides:[]}})};
 const raw={battle:{offerId:'first-ford',seed:42}};
 const mock=g=>()=>({firstBattle:()=>g});
 assert.throws(()=>entry(mock(raw),H,false),/Produkcyjny start/);
 assert.doesNotThrow(()=>entry(mock(raw),H,true));
 assert.throws(()=>entry(mock({hands:{}}),H,false),/Produkcyjny start/);
 const enabled=initMeasured(H,raw);
 assert.throws(()=>entry(mock(enabled),H,false),/Brak produkcyjnego wejścia CLI/);
 assert.throws(()=>entry(mock(enabled),H,false,()=>raw),/CLI nie uruchamia/);
 assert.throws(()=>entry(mock(enabled),H,false,()=>({battle:{...enabled.battle,seed:0}})),/inną bitwę/);
 assert.doesNotThrow(()=>entry(mock(enabled),H,false,()=>enabled));
 assert.equal(raw.battle.hands,undefined);
 assert.throws(()=>initMeasured({...H,start:b=>({...H.start(b),seed:0})},raw),/zmieniło planszę/);
 assert.throws(()=>initMeasured({...H,start:b=>b},raw),/nie zawiera prowadzenia/);
});

test('Przeprawa mimo śmierci liczy się tylko w jednej kolumnie i nie daje LOS bez poległych',()=>{
 const names=['P4','R0','wazenie','prowadzenie','prowadzenie-oslona','prowadzenie-pozno'];
 const qualified={groups:3,crossed:true,win:true,losses:0};
 const withDeath={...qualified,win:false,losses:1};
 const row={seed:1,crew:'K1',stream:1,plans:Object.fromEntries(names.map(p=>[p,p==='wazenie'?withDeath:qualified]))};
 assert.deepEqual(outcomes([row]).wazenie,{n:1,crossed:1,withoutFallen:0,crossedDespiteLoss:1,fallen:1});
 assert.deepEqual(compare([row],'P4','crossed').total,[1,0,0,0]);
 assert.deepEqual(compare([row],'P4').total,[0,0,1,0]);
 assert.throws(()=>outcomes([{...row,plans:{...row.plans,wazenie:{...withDeath,win:true}}}]),/Sprzeczne/);
});
test('Późny odruch oddaje akcję innemu, a po zużyciu kolejki prowadzi',()=>{
 const pass=opt('p','guard');
 const view={fallback:pass.id,options:[lead,pass],guides:[]};
 assert.equal(decide({...view,enemyReady:true},'prowadzenie-pozno'),'p');
 assert.equal(decide({...view,enemyReady:false},'prowadzenie-pozno'),'l');
 assert.equal(decide({...view,enemyReady:true,options:[lead,{...pass,actor:lead.actor}]},'prowadzenie-pozno'),'l');
});
