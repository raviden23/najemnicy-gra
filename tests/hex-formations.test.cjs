'use strict';
const test=require('node:test'),A=require('node:assert/strict'),{create}=require('../app/hex-core.cjs');
const U=(id,side,q,r,w,s=10,hp=25,armor=0)=>[id,side,q,r,w,hp,armor,s];
const P=(...a)=>U(a[0],'player',...a.slice(1)), E=(...a)=>U(a[0],'enemy',...a.slice(1));
const game=(units,ext={},seed=36,contra=false)=>create({seed,counterattack:contra,scenario:{width:8,height:6,formations:true,units,...ext}});
const act=(g,type,target,to)=>{const c=g.actions().find(c=>c.type===type&&(!target||c.target===target)&&(!to||c.to===to));A.ok(c,type);return c;};
const unit=(g,id)=>g.fact().units.find(u=>u.id===id);
test('tarcza i młot pchają, miecz bez tarczy nie, a cios zwykły nie przesuwa',()=>{
 const line=[P('A',2,2,'sword',30),E('B',3,2,'sword'),E('C',6,2,'pike')];
 const ordinary=game(line);A(!ordinary.actions().some(a=>a.type==='push'));ordinary.order(act(ordinary,'attack','B'));A.equal(unit(ordinary,'B').at,'3,2');
 for(const [w,equipment] of [['sword',{A:{shield:true}}],['hammer',{}]]){
  const g=game([P('A',2,2,w,30),...line.slice(1)],{equipment}),before=g.audit(),c=act(g,'push','B');
  A.equal(c.cost,act(g,'attack','B').cost);A.equal(g.preview(c).effect.to,'4,2');A.deepEqual(before,g.audit());
  g.order(c);A.equal(unit(g,'B').at,'4,2');A.equal(unit(g,'B').hp,25);A.deepEqual(g.audit().draws,[]);
 }
});
for(const type of ['obstacle','enemy','friendly'])test('kolizja '+type+' zostaje na polu i rani przewidzianych uczestników',()=>{
 const line=[P('A',2,2,'hammer',30),E('B',3,2,'sword'),E('D',6,2,'sword')];
 if(type!=='obstacle')line.push((type==='enemy'?E:P)('C',4,2,'pike',10,25,1));
 const g=game(line,{obstacles:type==='obstacle'?['4,2']:[]});const c=act(g,'push','B'),a=g.fact(),raw=g.audit(),p=g.preview(c).effect;
 A.equal(p.blockedBy.type,type==='obstacle'?'obstacle':'unit');A.equal(p.to,'3,2');A.deepEqual(p.impact.map(x=>[x.id,x.armorLoss,x.hpLoss]),type==='obstacle'?[['B',0,2]]:[['B',0,2],['C',1,1]]);
 A.deepEqual(g.fact(),a);A.deepEqual(g.audit(),raw);g.order(c);
 A.equal(unit(g,'B').at,'3,2');A.equal(unit(g,'B').hp,23);if(type!=='obstacle'){A.equal(unit(g,'C').at,'4,2');A.equal(unit(g,'C').hp,24);}
 A.equal(g.audit().draws.length,0);
});
test('hak otwiera realny zasięg sojusznika; zamiana jest wyuczona, atomowa i cofalna',()=>{
 const line=[P('A',2,2,'hook',30),P('C',1,2,'pike'),E('B',4,2,'sword'),E('D',6,2,'sword')];
 const g=game(line,{skills:{A:['swap']}});A(!g.reach('C').includes('4,2'));const c=act(g,'pull','B','3,2');A(g.preview(c).effect.alliesInRange.includes('C'));g.order(c);A(g.reach('C').includes(unit(g,'B').at));A.equal(g.audit().draws.length,0);
 const h=game(line,{skills:{A:['swap']}}),initial=h.fact();h.order(act(h,'swap','C'));A.deepEqual([unit(h,'A').at,unit(h,'C').at],['1,2','2,2']);A.equal(h.audit().draws.length,0);h.order(act(h,'undo'));A.deepEqual(h.fact(),initial);
 const k=game(line);A(!k.actions().some(x=>x.type==='swap'));
});
test('AI faktycznie uderza tarczą w skałę oraz hakiem tworzy zasięg dla innego wroga',()=>{
 const p=game([E('W',2,2,'sword',30),E('R',6,2,'sword'),P('A',3,2,'sword')],{obstacles:['4,2'],equipment:{W:{shield:true}}});A(p.audit().events.some(e=>e.type==='push'&&e.actor==='W'&&e.target==='A'));A(p.audit().events.some(e=>e.type==='collision'&&e.target==='A'));
 const q=game([E('W',2,2,'hook',30),E('R',1,2,'pike'),P('A',4,2,'sword')]);A(q.audit().events.some(e=>e.type==='pull'&&e.actor==='W'&&e.target==='A'));
});
test('pierwszy legalny cios, także pudło, daje jedną kontrę; poza zasięgiem nie zużywa',()=>{
 const g=game([P('A',2,2,'pike',30),E('B',4,2,'sword',10,40),E('C',6,2,'sword')],{},1600,true);
 const outside=act(g,'attack','B');A.equal(g.preview(outside).counterattack,null);g.order(outside);
 A(!unit(g,'B').counterUsed);g.order(act(g,'move',null,'3,2'));
 const close=act(g,'attack','B');const p=g.preview(close).counterattack;A.equal(p.actor,'B');A.equal(p.odds.hit+p.odds.graze+p.odds.miss,100);g.order(close);
 A(unit(g,'B').counterUsed);A.equal(g.audit().events.filter(e=>e.kind==='counterattack').length,1);
 const miss=game([P('A',2,2,'sword',30),E('B',3,2,'sword',10,40)],{},1600,true);miss.order(act(miss,'attack','B'));A.equal(miss.audit().events.find(e=>e.type==='attack').outcome,'miss');
 A.equal(miss.preview(act(miss,'attack','B')).counterattack,null);miss.order(act(miss,'attack','B'));A.equal(miss.audit().events.filter(e=>e.kind==='counterattack').length,1);
 const off=game([P('A',2,2,'sword',30),E('B',3,2,'sword',10,40)]);off.order(act(off,'attack','B'));A.equal(off.audit().draws.length,1);
});

test('przestawienie naprawdę opuszcza cudzy zasięg bez ciosu; kroku na skałę ani haka w zajęte pole nie ma',()=>{
 const g=game([P('A',2,2,'hammer',30),P('P',3,1,'sword'),E('B',3,2,'sword'),E('D',7,4,'sword')],{obstacles:['2,1']});
 A(!g.actions().some(c=>c.type==='move'&&c.to==='2,1'));
 g.order(act(g,'push','B'));A.equal(unit(g,'B').at,'4,2');A.equal(g.audit().draws.length,0);
 const k=game([P('A',2,2,'hook',30),P('C',3,2,'pike'),E('B',4,2,'sword'),E('D',6,2,'sword')]);
 A(!k.actions().some(c=>c.type==='pull'&&c.target==='B'));const prior=k.audit();A.throws(()=>k.order({type:'pull',actor:'A',target:'B',to:'3,2'}));A.deepEqual(k.audit(),prior);
});
test('obrońca zabity pierwszym ciosem nie kontratakuje',()=>{
 const g=game([P('A',2,2,'sword',30),E('B',3,2,'sword',10,5),E('D',7,4,'sword')],{},36,true);
 A(g.preview(act(g,'attack','B')).counterattack);g.order(act(g,'attack','B'));
 A.equal(unit(g,'B').hp,0);A.equal(g.audit().draws.length,1);
});

test('podgląd zderzenia nie obiecuje ciosu od sojusznika, który zginie',()=>{
 const g=game([P('A',2,2,'sword',30),E('B',3,2,'sword',10,42,3),P('C',4,2,'sword',10,1),P('D',3,1,'pike')],{equipment:{A:{shield:true}}});
 const c=act(g,'push','B'),prior=g.fact(),audit=g.audit(),p=g.preview(c).effect;
 A.equal(p.impact.find(x=>x.id==='C').hpLoss,1);A.deepEqual(p.alliesInRange,['D']);
 A.deepEqual(g.fact(),prior);A.deepEqual(g.audit(),audit);
 g.order(c);A.equal(unit(g,'C').hp,0);A.equal(unit(g,'B').at,'3,2');A.equal(g.audit().draws.length,0);
});

test('skała ma znak i legendę wyłącznie w nowej bitwie',()=>{
 const units=[P('A',2,2,'sword',30),E('B',5,2,'sword')],options={width:8,height:6,units,obstacles:['3,2']};
 const old=create({scenario:options}).show(),now=create({scenario:{...options,formations:true}}).show();
 A.match(old,/C3:A D3:· E3:· F3:B/);A(!old.includes('#'));A.match(now,/C3:A D3:# E3:· F3:B/);A.match(now,/# = skała/);
});
