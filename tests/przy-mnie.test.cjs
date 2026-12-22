'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {create}=require('../app/przy-mnie.cjs');
const {play}=require('../tools/pomiar-przy-mnie.cjs');
function identify(g,pred){
 const cmd=g.actions().find(pred); assert(cmd); return g.idFor(cmd);
}
test('Publiczny sterownik, nielegalny rozkaz nie zmienia widoku ani kolejnego rzutu',()=>{
 const api=require('../tools/przeprawa.cjs').create({seed:36,name:'Próba',scenario:'dwa-przesmyki'});
 assert.match(api.show(),/^Próba · runda 1/);
 assert(api.commands(true).includes('Zasłoń: Ira'));
 const a=create({seed:36}),b=create({seed:36});
 const before=[a.show(),a.commands(true),a.audit()];
 for(const x of ['999999','nie rób nic','-1'])assert.throws(()=>a.step(x),/dostępny rozkaz/);
 assert.deepEqual([a.show(),a.commands(true),a.audit()],before);
 for(const pred of [x=>x.type==='cover'&&x.actor==='Lena'&&x.target==='Ira',x=>x.type==='guard'&&x.actor==='Nera']){a.step(identify(a,pred));b.step(identify(b,pred));}
 assert.deepEqual(a.audit(),b.audit());
 assert(a.audit().draws.length>0);
});
test('Młot rozbija osłonę i wróg wykorzystuje powstałą szczelinę; można odpowiedzieć własnym ruchem',()=>{
 function run(move){
  const g=create({seed:36});
  g.step(identify(g,c=>c.type==='cover'&&c.actor==='Lena'&&c.target==='Ira'));
  const push=g.audit().events.at(-1);
  assert.deepEqual([push.kind,push.actor,push.target,push.opened],['push','Grot','Lena','Ira']);
  g.step(identify(g,c=>move?c.type==='move'&&c.actor==='Ira'&&c.to==='B3':c.type==='guard'&&c.actor==='Nera'));
  return g.audit();
 }
 const a=run(false),b=run(true);
 assert.deepEqual(a.draws,b.draws);
 assert.deepEqual([a.events.at(-1).target,a.events.at(-1).damage],['Ira',3]);
 assert.deepEqual([b.events.at(-1).target,b.events.at(-1).damage],['Lena',3]);
});
test('Publiczny terminal dochodzi do końca po legalnych, deterministycznych rozkazach',()=>{
 const seed=36, a=play(seed,true),g=create({seed});
 assert.equal(a.finish,'win');
 const commands=a.tape.map(c=>{
  const n=identify(g,k=>JSON.stringify(k)===JSON.stringify(c));g.step(n);return n;
 });
 const cli=spawnSync(process.execPath,['tools/przeprawa.cjs','--seed',String(seed),'--mala'],{
    encoding:'utf8',input:commands.join('\n')+'\n'
 });
 assert.equal(cli.status,0,cli.stderr);assert.match(cli.stdout,/Wygrana: żaden wróg nie pozostał na polu/);
 assert.match(cli.stdout,/Polegli:/);
});


test('Stary numer po ruchu nie wykonuje innego rozkazu ani nie zużywa losowania',()=>{
 const g=create({seed:36});
 const move=g.actions().find(c=>c.type==='move'&&c.actor==='Lena');
 const stale=g.idFor(move);
 const guard=g.actions().find(c=>c.type==='guard'&&c.actor==='Ira');
 const keep=g.idFor(guard);
 g.step(stale);
 assert.equal(g.idFor(guard),keep);
 const before=[g.show(),g.commands(true),g.audit()];
 assert.throws(()=>g.step(stale),/dostępny rozkaz/);
 assert.deepEqual([g.show(),g.commands(true),g.audit()],before);
 g.step(keep);
 assert.deepEqual(g.audit().tape.at(-1),guard);
});
test('Osłona, zerwanie i śmierć wskazują koszt, przyczynę i właściwą osobę',()=>{
 const g=create({seed:36});
 const get=pred=>g.actions().find(pred);
 const cover=get(c=>c.type==='cover'&&c.target==='Ira');
 assert.match(g.label(cover),/celność bez zmiany.*−1 PŻ/);
 assert.match(g.label(get(c=>c.type==='guard')),/−2 PŻ/);
 g.order(cover);
 assert.match(g.show(),/Lena przestaje osłaniać Irę: po odepchnięciu/);
 const end=play(36,true);
 const deaths=end.events.filter(e=>e.kind==='attack'&&e.text.includes('Poległ(a):'));
 assert(deaths.length>0);
 for(const e of deaths) assert(e.text.endsWith('Poległ(a): '+e.target+'.'));
});
