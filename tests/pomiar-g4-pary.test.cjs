'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {loadG4,startFord}=require('../tools/przeprawa-runtime.cjs');
const {draws}=require('../tools/pomiar-g4-los.cjs');
const {publicView}=require('../tools/pomiar-g4.cjs');
const {runPlan}=require('../tools/pomiar-g4-decyzje.cjs');
const {forkBattle}=require('../tools/gracz-szukajacy.cjs');
const a=require('../tools/pomiar-g4-pary-adapter.cjs');
const p=require('../tools/pomiar-g4-pary.cjs');

const tests=p.inputs('testowe');
const guard='module.exports={api:"g4r-public/1",name:"Kontrola-oslona",version:"1",'+
  'choose(v){return v.options.find(x=>x.type==="guard").id;}};';
const mirror='module.exports={api:"g4r-public/1",name:"Kopia-P4",version:"1",choose(v){return v.p4;}};';

test('PARY: cztery rozłączne kategorie, remis nie wnosi znaku, exact test dwustronny',()=>{
  function row(i,win1,win2){
    const arm=(win)=>({win,rollTrace:[1,2]});
    return {id:i,seed:i,crew:'K1',plans:{a:arm(win1),b:arm(win2)}};
  }
  const cases=[row(0,true,true),row(7,false,false),...Array.from({length:6},(_,i)=>row(i+1,true,false))];
  const q=p.pairSummary(cases,'a','b'), r=p.pairSummary(cases,'b','a');
  assert.deepEqual([q.both,q.leftOnly,q.rightOnly,q.neither,q.net,q.sharedPrefix],[1,6,0,1,6,16]);
  assert.equal(r.net,-6);
  assert.deepEqual(q.sign,r.sign);
  assert.equal(q.sign.p,0.03125);
  assert.equal(q.cluster.sign.p,q.sign.p);
  assert.deepEqual(p.sign(0,0),{n:0,p:1});
  assert.equal(p.sign(3,4).p,1);
  assert.equal(p.sign(3,1).p,0.625);
  // Four dice and two crews are not eight new independent board seeds.
  const sameWorld=cases.map(c=>({...c,seed:1}));
  assert.equal(p.pairSummary(sameWorld,'a','b').cluster.sign.p,1);
  assert.throws(()=>p.pairSummary(cases.concat(cases[0]),'a','b'),/Powtórzona/);
  assert.throws(()=>p.verifySharedPrefix([1,3],[1,2,3]),/rzutu nr 2/);
});

test('PARY: cały protokół seedów rozłączny; odmawia holdoutu bez osobnej zgody',()=>{
  assert.equal(tests.length,16);
  const held=p.inputs('holdout');
  assert.equal(held.length,16);
  const main=new Set(tests.map(x=>x.seed));
  assert(held.every(c=>!main.has(c.seed)));
  assert.throws(()=>p.holdoutGate({set:'holdout'},p.external(guard)),/Holdout zamknięty/);
  assert.throws(()=>p.measure(null,{set:'holdout'}),/Holdout zamknięty/);
  assert.throws(()=>p.measure(null,{set:'holdout',authorization:{set:'testowe'}}),/Holdout zamknięty/);
  assert.throws(()=>p.measure(null,{set:'testowe',starts:[held[0]]}),/nie pochodzi z kanonicznych/);
  assert.throws(()=>p.measure(null,{set:'testowe',starts:[tests[0],tests[0]]}),/Powtórzony/);
  assert.throws(()=>p.measure(null,{set:'testowe',starts:[tests[1],tests[0]]}),/przestawiony/);
  const changed=p.inputs('testowe')[0];
  changed.order.reverse();
  assert.throws(()=>p.measure(null,{set:'testowe',starts:[changed]}),/nie pochodzi z kanonicznych/);
  assert.deepEqual(p.inputs('testowe')[0],tests[0]);
  assert.throws(()=>p.flags(['--sha256','a'.repeat(64)]),/wymaga --plan/);
});

test('PARY: weryfikuje SHA i wersję, oddaje tylko jawną kopię niezależną od RNG',()=>{
  const load=loadG4(), e=a.engine(load), {seed,order}=tests[0], g=a.setup(load,e,seed,order);
  const want=crypto.createHash('sha256').update(guard).digest('hex');
  assert.equal(p.external(guard,{sha256:want}).sha256,want);
  assert.throws(()=>p.external(guard,{sha256:'a'.repeat(64)}),/inny SHA/);
  assert.throws(()=>p.external(guard.replace('g4r-public/1','g4r-public/0')),/aktualne API/);
  assert.throws(()=>p.external(guard.replace('version:"1"','version:1')),/Brak wersji/);
  assert.throws(()=>p.external(guard.replace('Kontrola-oslona','__proto__')),/własną nazwę/);
  assert.throws(()=>p.external('require("node:fs");'+guard),/require is not defined/);
  const b=forkBattle(g.battle,draws(e,seed,'K1')[0]);
  a.sameBoard(g.battle,b);
  const {view,legal}=a.playerInterface(e,b,order);
  assert.deepEqual(view,a.playerInterface(e,g.battle,order).view);
  const text=JSON.stringify(view);
  assert(!/"(?:seed|reserve|history|feed|outcome|rng|campaign|units|roll)":/.test(text));
  assert.equal(view.options.length,legal.length);
  assert.deepEqual(Object.keys(view).sort(),['active','actor','api','available','cells','enemies','foes','gates','groups',
    'intents','options','order','p4','party','people','ready','round','warnings'].sort());
  const altered=p.external(guard.replace('return v.options','v.party[0].at="TEST";return v.options'));
  assert.equal(typeof altered.make().decide(view),'string');
  assert.notEqual(view.party[0].at,'TEST');
  const invalid=p.external(guard.replace('v.options.find(x=>x.type==="guard").id','"obcy rozkaz"'));
  assert.throws(()=>a.play(e,g,order,invalid),/Kontrola-oslona.*legalnego rozkazu/);
});

test('PARY: dawny adapter nie zmienia natywnych rozkazów ani rozliczenia trzech planów i P4',()=>{
  const load=loadG4(), e=a.engine(load), {seed,order}=tests[0], g=a.setup(load,e,seed,order);
  for(const arm of a.arms){
    const old=runPlan({load,start:startFord,publicView},seed,order,arm);
    const result=a.play(e,g,order,arm);
    assert.deepEqual([result.groups,result.win,result.end,result.commands],
      [old.groups,old.win,old.end,old.orders],arm);
  }
  const old=a.play(e,g,order,'P4'), delegated=a.play(e,g,order,p.external(mirror));
  assert.deepEqual(delegated.commands,old.commands);
  assert.deepEqual(delegated.end,old.end);
  // Every real die is verified, not just the seed equality at initialization.
  const lying={...e,A:{...e.A,dispatch:(b,c)=>{
    const state=e.A.dispatch(b,c);
    return {...state,seed:(state.seed+1)>>>0};
  }}};
  assert.throws(()=>a.play(lying,g,order,'P4'),/Zmiana RNG poza/);
});

test('PARY: czułość dodatnia na prawdziwej grze i kontrola identycznych wydań',()=>{
  const load=loadG4(), e=a.engine(load), negative=[], positive=[], control=p.external(guard);
  for (const {seed,crew,order} of tests.slice(0,4)){
    const g=a.setup(load,e,seed,order), dice=draws(e,seed,crew);
    for(const [i,rolls] of dice.entries()){
      const kt=a.play(e,g,order,'K-T',{rolls});
      const again=a.play(e,g,order,'K-T',{rolls});
      const passive=a.play(e,g,order,control,{rolls});
      assert.deepEqual(kt,again);
      assert(passive.commands.filter(cmd=>order.includes(cmd.actor)).every(cmd=>cmd.type==='guard'));
      const visit={id:[seed,crew,i].join('/'),seed,crew};
      negative.push({...visit,plans:{kt,again}});
      positive.push({...visit,plans:{kt,passive}});
    }
  }
  const no=p.pairSummary(negative,'kt','again');
  const yes=p.pairSummary(positive,'kt','passive');
  assert.deepEqual([no.leftOnly,no.rightOnly,no.sign.p],[0,0,1]);
  assert(yes.leftOnly>yes.rightOnly,'Legalny słaby kontrolny plan powinien przegrać przynajmniej jedną parę netto.');
  assert(yes.sharedPrefix>0);
});
