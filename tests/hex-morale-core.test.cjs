'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const u=(id,side,q,r,w,sp=10,hp=25)=>[id,side,q,r,w,hp,0,sp];
const P=(id,...x)=>u(id,'player',...x),E=(id,...x)=>u(id,'enemy',...x);
const make=(units,extra={},seed=36)=>create({seed,scenario:{width:10,height:7,formations:true,morale:true,units,...extra}});
const pick=(g,type,target)=>g.actions().find(c=>c.type===type&&(!target||c.target===target));
const who=(g,id)=>g.fact().units.find(x=>x.id===id);
test('śmierć obok zmienia morale obu stron według odległości, a nie liczby całej strony',()=>{
 const first=[P('S',2,2,'sword',30),E('D',3,2,'sword',5,2),E('N',4,2,'sword',5),E('F',8,5,'sword',5)];
 for(const mirror of [false,true]){
  const g=make(mirror?first.map(([id,side,...tail])=>[id,side==='player'?'enemy':'player',...tail]):first);
  if(!mirror)g.order(pick(g,'attack','D'));
  A.equal(who(g,'N').morale,62);A.equal(who(g,'F').morale,100);
  A(g.audit().events.some(e=>e.type==='morale'&&e.actor==='N'&&e.source==='D'&&e.reason==='death'));
 }
});
test('jedna śmierć daje jedną lokalną falę; wtórna panika nie wszczyna następnej',()=>{
 const g=make([P('S',2,2,'sword',30),E('D',3,2,'sword',5,2),E('N',4,2,'sword',5),E('P',5,2,'sword',5),E('F',6,2,'sword',5)],{moraleStart:{N:40,P:40,F:40}});
 g.order(pick(g,'attack','D'));
 A.deepEqual(['N','P','F'].map(id=>who(g,id).morale),[2,20,40]);A.equal(g.fact().finish,null);
 const ev=g.audit().events;A(ev.some(e=>e.type==='morale'&&e.actor==='P'&&e.reason==='panic'&&e.source==='N'));A(!ev.some(e=>e.type==='morale'&&e.actor==='F'));
});
test('jawna przewaga 2:0 zmienia ten sam graniczny rzut; podgląd nic nie losuje',()=>{
 const rows=near=>[P('A',2,2,'sword',30),P('B',near?3:1,near?1:0,'sword',20),E('D',3,2,'sword',5),E('F',8,5,'sword',5)];
 // Pierwszy rzut z 1050 trafia do przedziału 62–66%.
 for(const near of [false,true]){
  const g=make(rows(near),{},1050), c=pick(g,'attack','D'),audit=g.audit();
  A.equal(g.preview(c).numbers.bonus,near?4:0);A.equal(c.odds.hit,near?66:62);A.deepEqual(g.audit(),audit);
  g.order(c);A.equal(g.audit().events.find(e=>e.type==='attack').outcome,near?'hit':'graze');
 }
});
test('publiczne grupy mają różne rzeczywiste zachowania i następny rozkaz, ale nie przyszły cel',()=>{
 const groups=[{id:'s',name:'Tarcze',style:'shield',members:['S']},{id:'l',name:'Łuki',style:'bow',members:['L']}];
 const g=make([E('S',2,2,'sword',32),E('L',6,2,'bow',30),P('A',3,2,'sword',20),P('B',4,2,'sword',19)],{enemyGroups:groups,equipment:{S:{shield:true}}});
 const ev=g.audit().events,view=g.fact().enemyGroups;
 A(ev.some(e=>e.type==='push'&&e.actor==='S'));A(ev.some(e=>e.type==='move'&&e.actor==='L'&&e.to==='7,2'));
 A.deepEqual(view.map(x=>x.order),['Trzymaj linię','Skupiony ostrzał']);A(view.every(g=>!Object.hasOwn(g,'target')));
});

test('obie strony: ostatnia żywa postać wycofuje się natychmiast, nie jako poległa',()=>{
 for(const mirror of [false,true]){
  const lit=[P('S',2,2,'sword',30),E('D',3,2,'sword',5,2),E('N',4,2,'sword',5)];
  const g=make(mirror?lit.map(([id,side,...tail])=>[id,side==='player'?'enemy':'player',...tail]):lit,{moraleStart:{N:50}});
  if(!mirror)g.order(pick(g,'attack','D'));
  const f=g.fact();A.equal(f.finish,mirror?'loss':'win');A.equal(f.breakdown.side,mirror?'player':'enemy');
  A.deepEqual(f.breakdown.firstCause,{actor:'N',reason:'death',source:'D',tick:0});
  A.equal(who(g,'N').hp,25);A(who(g,'N').retreated);A.equal(who(g,'D').hp,0);A.equal(who(g,'D').retreated,false);
  A.equal(f.queue.length,0);A.equal(f.active,null);A.equal(g.actions().length,0);A.equal(g.reach('N').length,0);
  A(!g.audit().events.some(e=>e.type==='attack'&&e.target==='N'));
 }
});
test('samotny stabilny łucznik nie jest fałszywym załamaniem; stary szkielet nadal może uciec',()=>{
 const units=[P('S',1,1,'sword',30),E('N',8,5,'bow',10)];
 const fresh=make(units),old=make(units,{morale:false});
 fresh.order(pick(fresh,'end'));old.order(pick(old,'end'));
 A.equal(old.fact().finish,'win');A.equal(old.fact().escaped,'N');
 A.equal(fresh.fact().finish,null);A.equal(fresh.fact().breakdown,null);A(!who(fresh,'N').retreated);
 A(!fresh.audit().events.some(e=>e.type==='flee'));
});
test('preview i fact nazywają zagrożonego lokalną presją, ale sam odczyt nic nie zmienia',()=>{
 const g=make([P('A',2,2,'sword',30),P('B',3,1,'sword',20),E('D',3,2,'sword',5),E('F',8,5,'sword',5)],{moraleStart:{D:40}});
 const x={actor:'D',morale:40,reason:'surrounded',attackers:2,supporters:0},audit=g.audit();
 A.deepEqual(who(g,'D').nearBreak,x);A.deepEqual(g.preview(pick(g,'attack','D')).moraleRisk,[x]);A.deepEqual(g.audit(),audit);
});

test('ryzyko morale po kroku przewiduje pole docelowe bez ruszania stanu',()=>{
 const g=make([P('A',2,2,'sword',35),P('Far',0,0,'sword',4),E('B',4,2,'bow',5),E('C',3,3,'bow',5)],{moraleStart:{A:35}});
 const c=g.actions().find(c=>c.type==='move'&&c.to==='3,2'),before=g.fact(), audit=g.audit();
 const expected={actor:'A',morale:35,reason:'surrounded',attackers:2,supporters:0};
 A.equal(who(g,'A').nearBreak,null);A.deepEqual(g.preview(c).moraleRisk,[expected]);A.deepEqual(g.fact(),before);A.deepEqual(g.audit(),audit);
 g.order(c);A.deepEqual(who(g,'A').nearBreak,expected);g.order(pick(g,'end'));A(who(g,'A').retreated);
});
test('deterministyczna kolizja nie liczy poległego wsparcia w przepowiedzianym ustawieniu',()=>{
 const g=make([P('A',2,2,'sword',35),P('B',3,3,'sword'),E('Cel',3,2,'sword'),E('Wsparcie',4,2,'sword',10,1)],{equipment:{A:{shield:true}}});
 const c=pick(g,'push','Cel'),before=g.fact(),audit=g.audit();
 A.equal(g.preview(pick(g,'attack','Cel')).numbers.supporters,1);
 A.equal(g.preview(c).effect.impact.find(x=>x.id==='Wsparcie').hpLoss,1);
 A.deepEqual(g.preview(c).effect.numbers,{attackers:2,supporters:0,bonus:4});
 A.deepEqual(g.fact(),before);A.deepEqual(g.audit(),audit);
 g.order(c);A.equal(who(g,'Wsparcie').hp,0);
 A.deepEqual(g.preview(pick(g,'attack','Cel')).numbers,{attackers:2,supporters:0,bonus:4});
});

test('deterministyczna śmierć od zderzenia ostrzega tylko lokalnego żywego świadka',()=>{
 const fixture=hp=>make([P('A',2,2,'sword',35),E('Cel',3,2,'sword',10,hp),E('Bliski',3,1,'pike'),E('Daleki',8,5,'sword')],{equipment:{A:{shield:true}},obstacles:['4,2'],moraleStart:{Bliski:50,Daleki:50}});
 const game=fixture(2),cmd=pick(game,'push','Cel'),before=game.fact(),audit=game.audit();
 A.deepEqual(game.preview(cmd).moraleRisk,[{actor:'Bliski',morale:50,reason:'death',source:'Cel',projected:true}]);
 A.deepEqual(game.fact(),before);A.deepEqual(game.audit(),audit);
 A(!game.preview(pick(game,'attack','Cel')).moraleRisk.some(x=>x.projected),'zwykły cios nie ma znanego wyniku');
 game.order(cmd);A(who(game,'Bliski').retreated);A(who(game,'Bliski').hp>0);A.equal(who(game,'Daleki').morale,50);A(!who(game,'Daleki').retreated);A.deepEqual(game.audit().draws,[]);
 const survives=fixture(3),hit=pick(survives,'push','Cel');
 A(!survives.preview(hit).moraleRisk.some(x=>x.projected));survives.order(hit);A.equal(who(survives,'Cel').hp,1);A(!who(survives,'Bliski').retreated);
});
