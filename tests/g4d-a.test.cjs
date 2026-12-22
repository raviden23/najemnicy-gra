'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {loadG4,startFord}=require('../tools/przeprawa-runtime.cjs');
const {session}=require('../tools/g4d-a.cjs');
const {policy}=require('../tools/g4d-a-plan.cjs');
const load=loadG4(),A=load('../battle/core.cjs'),C=load('../battle/convoy.cjs'),
  H=load('../battle/busy-hands.cjs'),field=load('../battle/field.cjs');
const start=()=>H.start(startFord(load,{seed:36,name:'Zajęte ręce'}).battle);
const person=(b,id)=>b.units.find(u=>u.id===id);
const arm=(b,u)=>{b.units.forEach(v=>{v.ready=v.id===u;});b.side='player';b.active=null;};
function river(){
  const b=start();
  b.round=2;
  b.convoy.families=[{no:1,at:'C3',done:false}];
  person(b,'ira').at='C3';person(b,'miran').at='C4';
  person(b,'foe:0').at='D4'; person(b,'foe:1').at='F5';
  return b;
}
test('surowy wariant jest lokalny i suchy brzeg nie wymaga prowadzenia',()=>{
  const base=startFord(load,{seed:36,name:'Zajęte ręce'}).battle;
  assert.equal(base.hands,undefined);assert(!A.legal(base).some(c=>c.type==='coverAlly'||c.type==='lead'));
  const b=H.start(base);assert(!A.legal(b).some(c=>c.type==='lead'));
  assert(C.preview(b)[0].choices.some(c=>!c.reason&&/^C/.test(c.at)));
  assert.equal(base.hands,undefined);
});
test('późne prowadzenie rozlicza się w tej samej rundzie i nie przecieka do następnej',()=>{
  const b=river();arm(b,'ira');
  const lead=A.legal(b).find(c=>c.type==='lead'&&c.group===1&&c.to==='D3');
  assert(lead);
  const next=A.dispatch(b,lead);
  assert.equal(next.round,3);
  assert.equal(next.convoy.families.find(x=>x.no===1).at,'D3');
  assert.equal(next.hands.guides.length,0);
  assert(!person(next,'ira').guarding);
  assert.throws(()=>A.dispatch(b,{...lead,group:77}),/BATTLE_ORDER/);
});
test('osłona zmienia wyłącznie już legalny cel; trafienie przewodnika przerywa jedną przeprawę',()=>{
  const b=river();arm(b,'ira');person(b,'ira').at='D3';person(b,'foe:0').ready=true;
  const lead=A.legal(b).find(c=>c.type==='lead'&&c.group===1&&c.to==='D3');assert(lead);
  const q=A.dispatch(b,lead);
  assert.equal(q.side,'enemy');
  const legal=A.legal(q),attack=legal.find(c=>c.type==='attack'&&c.actor==='foe:0'&&c.target==='ira');
  const defender=legal.find(c=>c.type==='attack'&&c.actor==='foe:0'&&c.target==='miran');assert(attack&&defender);
  assert.deepEqual(H.retarget(q,attack,legal),attack);
  const guarded=structuredClone(q);person(guarded,'miran').guarding=true;
  guarded.hands.covers=[{actor:'miran',target:'ira'}];
  assert.deepEqual(H.retarget(guarded,attack,A.legal(guarded)),defender);
  const branches=A.attackBranches(q,attack);
  assert(branches.some(x=>x.hit==='full'));assert(branches.some(x=>x.hit==='miss'));
  for(const x of branches){
    const interrupted=x.b.feed.some(e=>e.type==='familyInterrupted'&&e.no===1);
    assert.equal(interrupted,x.hit!=='miss');
  }
  person(guarded,'miran').at='B3';
  assert.deepEqual(H.retarget(guarded,attack,A.legal(guarded)),attack);
});
test('po rezerwie i zejściu rabusiów jeden rozkaz rozlicza ostrożne przejście bez przeklikiwania',()=>{
  const b=river();b.round=5;b.convoy.reserveUnit=null;
  b.units.filter(u=>u.side==='enemy').forEach(u=>{u.hp=0;u.ready=false;});
  person(b,'foe:0').fordReserve=true;
  b.convoy.families=[1,2,3].map(no=>({no,at:'C3',done:false}));
  const c=A.legal(b).find(c=>c.type==='guard'&&c.actor==='ira');
  const d=A.dispatch(b,c);
  assert.equal(d.outcome,'win');assert.equal(d.progress.done,3);
  assert(d.feed.some(e=>e.type==='familyPrepare'));
  assert.equal(d.step,b.step+1);
});
test('ponumerowane rozkazy prawdziwego CLI prowadzą od startu do końca',()=>{
  const game=session(load,246017);
  const e={A,C,field};
  assert.match(game.show(),/Runda 1/);
  let lines=0;
  while(!game.state.outcome){
    assert(++lines<60);
    const {seed,...b}=game.state,c=policy(e,b,'lead-first'),next=game.choices().findIndex(x=>JSON.stringify(x)===JSON.stringify(c));
    assert(next>=0);game.order(next+1);
  }
  assert.match(game.show(),/Koniec w rundzie/);
  assert.equal(game.state.progress.done,3);
  assert(A.result(game.state).units.every(u=>!u.dead));
});

test('naturalna przeprawa: zajęty przewodnik, rzeczywisty cios i legalnie osłaniający',()=>{
  let b=start(),n=0;
  while(b.step<16&&!b.outcome){
    assert(++n<30);
    const {seed,...state}=b;
    const c=b.side==='enemy'?A.choose(b):policy({A,C,field},state,'lead-first');
    b=A.dispatch(b,c);
  }
  assert.deepEqual([b.round,b.step],[3,16]);
  const guard=A.legal(b).find(c=>c.type==='coverAlly'&&c.actor==='ira'&&c.target==='lena');
  assert(guard);
  assert.equal(person(b,'lena').ready,false);
  assert.equal(b.hands.guides.find(g=>g.actor==='lena').due,3);
  const out=[];
  for(const first of [guard,{type:'guard',actor:'ira'}]){
    let d=A.dispatch(b,first),k=0;
    while(!d.outcome&&d.side==='enemy'){assert(++k<6);d=A.dispatch(d,A.choose(d));}
    const e=d.feed.slice(b.feed.length),hit=e.find(x=>x.type==='attack');
    assert(hit);
    out.push({hit,broken:e.find(x=>x.type==='familyInterrupted')});
  }
  assert.equal(out[0].hit.actor,out[1].hit.actor);
  assert.equal(out[0].hit.roll,out[1].hit.roll);
  assert.equal(out[0].hit.target,'ira');
  assert.equal(out[1].hit.target,'lena');
  assert.equal(out[0].broken,undefined);
  assert.equal(out[1].broken.no,1);
  assert.equal(out[1].broken.foe,out[1].hit.actor);
});

test('standalone i zwykłe CLI używają aktywnego prowadzenia; kampania i pomiary historyczne nie',()=>{
  const solo=load('../app/solo.cjs').firstBattle();
  assert(H.active(solo.battle));
  const normal=startFord(load,{seed:36,name:'Pierwsza przeprawa'});
  assert.equal(H.active(normal.battle),false);
  const entry=require('../tools/przeprawa.cjs');
  assert.deepEqual(entry.start(load).battle,solo.battle);
  const cli=entry.createFord();
  assert.match(cli.show(),/przewodnik/iu);
  assert.doesNotMatch(cli.show(),/osłona następnego kroku/i);
});
