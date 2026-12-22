'use strict';
const {test}=require('node:test'),A=require('node:assert/strict'),{create,distance}=require('../app/hex-core.cjs');
const scen={width:5,height:4,units:[['A','player',2,2,'sword',20,2,19],['B','enemy',2,1,'pike',18,3,10]]};
test('sześć równorzędnych sąsiadów i obie pule',()=>{
 const v=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
 for(const [q,r] of v)A.equal(distance({q:0,r:0},{q,r}),1);
 for(const pool of ['shared','split']){let g=create({scenario:scen,pool}),a=g.actions().find(c=>c.type==='move'&&!c.reactions.length);g.order(a);A.equal(g.fact().ap[pool==='shared'?'shared':'move'],pool==='shared'?4:1);if(pool==='split')A.equal(g.fact().ap.act,3);}
});
test('publiczny podgląd trasy i dokładne szanse nie pobierają losu; pewny powrót zwykłego kroku',()=>{
 const g=create({scenario:scen}),a=g.actions().find(c=>c.type==='move'&&c.reactions.length),b=g.actions().find(c=>c.type==='move'&&!c.reactions.length),init=g.fact(),g0=g.audit();
 const p=g.preview(a);A.equal(p.route.length,2);const o=p.action.reactions[0].odds;A.equal(o.hit+o.graze+o.miss,100);
 A.equal(p.remaining.shared,4);A.deepEqual(g.fact(),init);A.deepEqual(g.audit(),g0);
 A.throws(()=>g.step('99999'),/dostępny/);A.deepEqual(g.audit(),g0);
 g.order(b);g.order(g.actions().find(c=>c.type==='undo'));A.deepEqual(g.fact(),init);A.deepEqual(g.audit().draws,[]);
});
test('normalny cios rozlicza pancerz i nie daje riposty',()=>{
 const g=create({scenario:scen}),c=g.actions().find(c=>c.type==='attack');g.order(c);
 let hits=g.audit().events.filter(e=>e.type==='attack');A.equal(hits.length,1);A.equal(hits[0].reaction,false);A.equal(hits[0].actor,'A');A(hits[0].armorLoss>0);A.equal(g.fact().units.find(x=>x.id==='B').at,'2,1');
});
test('tylko rzeczywista aktywacja ostatniego wroga bez ciosu daje ucieczkę',()=>{
 const scene={width:7,height:5,units:[['A','player',0,0,'sword',10,2,20],['B','enemy',6,4,'sword',11,1,4]]};
 const g=create({scenario:scene});A.equal(g.fact().finish,null);let i=0;
 while(!g.fact().finish&&i++<5)g.order(g.actions().find(c=>c.type==='end'));
 A.equal(g.fact().escaped,'B');A.equal(g.fact().finish,'win');A.equal(g.audit().draws.length,0);
});

test('kolejka daje szybszemu czasem dwie aktywacje, nigdy trzy z rzędu; odnowienie jest w czasie bitwy',()=>{
 const scenario={width:8,height:4,units:[['A','player',1,2,'pike',30,9,40],['C','player',1,1,'sword',20,2,5],['B','enemy',5,2,'sword',30,6,5],['D','enemy',6,2,'sword',30,6,5]]};
 const g=create({scenario});A.equal(g.fact().units.find(u=>u.id==='A').initiative,37);A.equal(g.fact().active,'A');
 const f=g.fact();A(f.queue.length>=6);A(f.queue.every((u,i,q)=>i===0||u.tick>=q[i-1].tick));A.equal(f.queue[0].id,'A');
 g.order(g.actions().find(c=>c.type==='special'));const readyAt=g.fact().units.find(x=>x.id==='A').cooldownAt;A.equal(readyAt,20);
 let checked=0;
 for(let i=0;i<6&&!g.fact().finish;i++){
  if(g.fact().active==='A'&&g.fact().tick<readyAt){A(!g.actions().some(a=>a.type==='special'));checked++;}
  g.order(g.actions().find(c=>c.type==='end'));
 }
 const turns=g.audit().events.filter(e=>e.type==='turn').map(e=>e.actor);A(turns.some((a,i)=>i>0&&a===turns[i-1]));A(!turns.some((a,i)=>i>1&&a===turns[i-1]&&a===turns[i-2]));A(checked>=2);
});

test('ujawnionej reakcji nie można cofnąć; draśnięcie nie zatrzymuje, pełny cios zatrzymuje',()=>{
 for(const [seed,outcome] of [[36,'hit'],[1100,'graze'],[1600,'miss']]){
  const g=create({seed,scenario:scen}),c=g.actions().find(x=>x.type==='move'&&x.to==='2,3');
  A(c.reactions.length);A.equal(g.preview(c).irreversible,true);A.deepEqual(g.audit().draws,[]);
  g.order(c);const event=g.audit().events.findLast(x=>x.type==='attack');
  A(event?.reaction);A.equal(event.outcome,outcome);A(!g.fact().undoable);A(!g.actions().some(x=>x.type==='undo'));
  A.equal(g.fact().units.find(u=>u.id==='A').moveStopped,event.outcome==='hit');
 }
});

test('AI wybiera dostępny słabszy cel dwa pola dalej zamiast tego tuż obok',()=>{
 const scene={width:6,height:5,units:[['Twardy','player',2,1,'sword',25,9,5],['Ranny','player',2,0,'sword',4,0,6],['Wróg','enemy',2,2,'pike',15,2,25]]};
 const g=create({seed:36,scenario:scene});const ev=g.audit().events.find(e=>e.type==='attack');A.equal(ev.actor,'Wróg');A.equal(ev.target,'Ranny');
});
test('te same pięć broni można wykonać po obu stronach',()=>{
 for(const w of ['sword','pike','bow','dagger','hammer'])for(const side of ['player','enemy']){
  const x=w==='bow'?4:3, other=side==='player'?'enemy':'player';
  const scene={width:7,height:5,units:[['U',''+side,2,2,w,20,2,30],['V',other,x,2,'sword',20,5,7]]};
  const g=create({seed:36,scenario:scene});
  if(side==='player')g.order(g.actions().find(c=>c.type==='attack'));
  let ev=g.audit().events.find(e=>e.type==='attack');A.equal(ev.actor,'U');A.equal(ev.target,'V');
  if(w==='dagger')A.equal(ev.armorLoss,0);else A(ev.armorLoss>0);
 }
});

test('zagrodzenie należy do włóczni, nie do imienia; bez rozkazu zmiany sprzętu',()=>{
 const change=weapon=>create({seed:36,scenario:{...scen,units:scen.units.map(row=>row[0]==='A'?[...row.slice(0,4),weapon,...row.slice(5)]:row)}});
 for(const [w,available] of [['pike',true],['sword',false],['hammer',false]]){
  const game=change(w);A.equal(game.actions().some(x=>x.type==='special'),available);
  A(!game.actions().some(x=>x.type==='swap'||x.type==='push'));
 }
});

test('deterministyczne zagrodzenie po próbnym kroku pozwala cofnąć spójny ciąg',()=>{
 const scenario={width:7,height:5,units:[['Iga','player',2,2,'pike',18,2,30],['Drugi','enemy',6,4,'sword',20,5,10]]};
 const g=create({scenario,seed:36}),first=g.fact(),draws=g.audit().draws;
 const step=g.actions().find(c=>c.type==='move'&&c.to==='2,1');
 A.equal(g.preview(step).irreversible,false);g.order(step);
 const brace=g.actions().find(c=>c.type==='special');
 A.equal(g.preview(brace).irreversible,false);g.order(brace);
 A(g.fact().units.find(u=>u.id==='Iga').cooldownAt>0);A(g.fact().undoable);A.deepEqual(g.audit().draws,draws);
 const undo=g.actions().find(c=>c.type==='undo');A.match(g.label(undo),/działania od niego/);g.order(undo);
 A.deepEqual(g.fact(),first);A.deepEqual(g.audit().draws,draws);
});
