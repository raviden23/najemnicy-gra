'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../app/przy-mnie.cjs');
const {spawnSync}=require('node:child_process');
const game=()=>create({scenario:'ogien',seed:36});
const choice=(g,actor,type,to)=>g.actions().find(c=>c.actor===actor&&c.type===type&&c.to===to);
const play=(g,actor,type,to)=>{const c=choice(g,actor,type,to);assert.ok(c);g.order(c)};
test('dwie osoby, obie strony, koszt kolejki, publiczne autorstwo i bez zmiany rzutu',()=>{
 const g=game();play(g,'Tola','oil','E8');assert.equal(g.fact().units.find(u=>u.id==='Tola').ready,false);
 assert.deepEqual(g.fact().terrain.map(({exit,...tile})=>tile),[{at:'E8',kind:'oil',actor:'Tola',side:'player'},{at:'E7',kind:'oil',actor:'Kuna',side:'enemy'}]);
 const before=JSON.stringify([g.fact(),g.audit(),g.commands(true)]);assert.throws(()=>g.order({actor:'Tola',type:'ignite',to:'E8'}));assert.equal(JSON.stringify([g.fact(),g.audit(),g.commands(true)]),before);
 play(g,'Ada','ignite','E8'); const fact=g.fact(), events=g.audit().events;
 assert.equal(fact.units.find(u=>u.id==='Ada').ready,false);assert.equal(g.audit().draws.length,0);
 assert.deepEqual(events.filter(e=>e.kind==='fire').map(e=>[e.actor,e.target,e.damage]),[['Ada','Igor',2],['Sroka','Nera',2]]);
 assert.equal(fact.lastResolution.replies.length,1);assert.match(fact.lastResolution.own,/Igor/);assert.match(fact.lastResolution.replies[0],/Nera/);
});
test('wróg używa naszego ognia przy rzeczywistym odepchnięciu',()=>{
 const g=game();play(g,'Tola','oil','C8');play(g,'Ada','ignite','C8');
 assert.deepEqual(g.audit().events.slice(-2).map(e=>[e.kind,e.target,e.to]),[['push','Tola','C8'],['fire','Tola','C8']]);
 assert.equal(g.fact().units.find(x=>x.id==='Tola').hp,7);assert.equal(g.fact().lastResolution.replies.length,1);
});
test('stanie na płonącym polu rani na koniec rundy, ogień na pustym polu jest jawny',()=>{
 const g=game();play(g,'Tola','oil','C8');play(g,'Ada','ignite','C8');
 // Po pchnięciu C8 jest początkowo zajęte; Tola pozostaje w ogniu.
 const hp=g.fact().units.find(x=>x.id==='Tola').hp;
 for(let i=0;i<6&&g.fact().round===1;i++){const a=g.actions().find(x=>x.type==='guard');assert.ok(a);g.order(a);}
 assert.ok(g.audit().events.some(e=>e.kind==='fire'&&e.target==='Tola'&&e.text.includes('koniec rundy')));
 assert.ok(g.fact().units.find(x=>x.id==='Tola').hp<hp);
 const f=game();play(f,'Tola','oil','D9');play(f,'Ada','ignite','D9');
 // Nikt nie stoi na D9. Jan/Tola w tej aktywacji nie gwarantują wejścia z każdego heksu.
 assert.ok(f.fact().terrain.some(x=>x.at==='D9'&&x.kind==='fire'));
});
test('publiczne CLI otwiera właściwe trzy scenariusze i odtwarza kombo',()=>{
 for(const [flag,name] of [['--ogien','Ogień na polu'],['--mala','Przy mnie'],['--srednia','Dwa przesmyki']]){
  const r=spawnSync(process.execPath,['tools/przeprawa.cjs','--seed','36',...(flag?[flag]:[])],{input:flag!=='--ogien'?'wyjdź\n':'52\n56\nwyjdź\n',encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');assert.ok(r.stdout.startsWith(name));
  if(flag==='--ogien')assert.match(r.stdout,/Sroka podpala olej na E7/);else assert.doesNotMatch(r.stdout,/Rozlej olej/);
 }
});
test('przed rozlaniem: obie strony i zapłon; po odpowiedzi ściany, zajętość i zużycie kolejki',()=>{
 const g=game(), target=()=>choice(g,'Tola','oil','E8');
 const p=g.label(target());assert.match(p,/nasi: Ada; wrogowie: Sroka/);assert.match(p,/Jeśli Igor zostanie, zapłon zabierze 2 PŻ/);
 play(g,'Tola','oil','E8');const occupied=g.fact().terrain.find(t=>t.at==='E7');
 assert.equal(occupied.kind,'oil');assert.match(occupied.exit,/Nera: brak legalnego wyjścia \(ściany E6; zajęte D7, F7, E8\)/);
 assert.deepEqual(g.actions().filter(c=>c.actor==='Nera'&&c.type==='move'),[]);
 assert.match(g.label(choice(g,'Ada','ignite','E8')),/Igor straci 2 PŻ/);
 const other=game();play(other,'Ada','guard');const label=other.label(choice(other,'Tola','oil','E8'));
 assert.match(label,/nasi: nikt; wrogowie: Sroka/);
});
