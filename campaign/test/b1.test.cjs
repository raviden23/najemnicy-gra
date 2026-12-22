'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const c = require('../core.cjs');
const b = require('../../battle/core.cjs');
const example = require('../../battle/example.cjs');

const seed=246013;
const start=()=>c.create({settlement:'legacy',name:'Próba B1',seed});
const run=(state, ...commands)=>commands.reduce(c.dispatch,state);
const hire=id=>({type:'hire',id});
const accept=offerId=>({type:'accept',offerId});
const tick=hours=>({type:'tick',hours});
const begin={type:'begin'};
const close={type:'closeReport'};
const first=accept('first-ford');
const recover=accept('first-recover');
const save=state=>c.importSave(c.exportSave(state));
const startFord=(ids=['ira','olin'])=>run(start(),...ids.map(hire),first,tick(6),begin);
const resultFord=state=>example.firstFord(state.pending).result;

function changed(o,f){
  const u=JSON.parse(JSON.stringify(o)); f(u);return u;
}

test('recruitment charges the actual candidate and public cards expose no exact roll',()=>{
  const base=start();const ira=c.preview(base,hire('ira'));const olin=c.preview(base,hire('olin'));
  assert.equal(ira.cost,8);assert.equal(olin.cost,16);
  assert.notDeepEqual(ira.ranges,olin.ranges);
  assert.equal(ira.stats,undefined);
  assert.equal(ira.potential,undefined);
  assert.equal(base.gold,32);
  assert.throws(()=>run(base,first),{code:'NEED_RECRUIT'});
  for(const candidate of [ira,olin]){
    const next=run(base,hire(candidate.id));
    const recruited=next.roster[candidate.id];
    assert.equal(next.gold,base.gold-candidate.cost);
    assert.deepEqual(recruited.equipment,candidate.equipment);
    for(const [k,[min,max]] of Object.entries(candidate.ranges))
      assert.ok(recruited.stats[k]>=min&&recruited.stats[k]<=max);
    assert.throws(()=>run(next,hire(candidate.id)),{code:'NO_CANDIDATE'});
  }
});

test('preview is repeatable and cannot alter the hidden recruitment roll or state',()=>{
  const base=start(); const before=c.exportSave(base);
  for(let i=0;i<40;i++){c.preview(base);c.preview(base,hire('ira'));c.preview(base,first);}
  assert.equal(c.exportSave(base),before);
  assert.deepEqual(run(base,hire('ira')),run(save(base),hire('ira')));
  const debug=c.preview(base);
  debug.recruits[0].look.face=777;
  assert.notEqual(c.preview(base).recruits[0].look.face,777);
});

test('travel uses real hours, pauses and resumes; arrival remains a saveable boundary',()=>{
  const moving=run(start(),hire('ira'),first,tick(2));
  assert.equal(moving.hour,2);
  assert.equal(moving.travel.to,'ford');
  assert.equal(moving.place,'home');
  assert.equal(moving.travel.elapsed,2);
  const pause={type:'pause',paused:true};
  const paused=save(run(moving,pause));
  assert.equal(run(paused,tick(24)).hour,2);
  const reached=run(paused,{type:'pause',paused:false},tick(24));
  assert.equal(reached.hour,6);
  assert.equal(reached.place,'ford');
  assert.equal(reached.pending,null);
  assert.equal(reached.travel,null);
  assert.equal(reached.paused,true);
  assert.deepEqual(run(reached,begin),run(save(reached),begin));
  assert.throws(()=>c.exportSave(run(reached,begin)),{code:'SAVE_PHASE'});
});

test('real A ford is replayable and settles a voluntary retreat without forcing the base',()=>{
  const state=startFord();
  const offerSeed=state.pending.battleSeed;
  const {commands,result}=example.firstFord(state.pending);
  assert.ok(commands.length>2);
  assert.equal(result.outcome,'retreat');
  assert.deepEqual(result.progress,{done:1,total:3});
  const agenda=b.create(state.pending);
  const replay=commands.reduce(b.dispatch,agenda);
  assert.deepEqual(b.result(replay),result);
  const next=run(state,{type:'settle',result});
  assert.equal(next.pending,null);
  assert.equal(next.undertaking,null);
  assert.equal(next.place,'ford');
  assert.equal(next.gold,state.gold+7);
  assert.equal(next.rations,state.rations);
  assert.equal(next.cargo.buckle,1);
  assert.equal(next.completed.length,1);
  assert.equal(next.completed[0].renown,1);
  for(const {id,hp,armorLeft,injury,dead} of result.units){
    const who=next.roster[id];
    assert.deepEqual([who.hp,who.equipment.durability,who.injury,who.dead],[hp,armorLeft,injury,dead]);
  }
  for(const version of [next,save(next)])
    assert.throws(()=>run(version,{type:'settle',result}),{code:'DUPLICATE_RESULT'});
  const later=run(save(next),close,recover);
  assert.equal(later.place,'ford');
  assert.equal(later.travel.to,'mill');
  assert.equal(later.undertaking.early,true);
  const arrived=run(later,tick(4));
  assert.equal(arrived.place,'mill');
  const second=run(save(arrived),begin);
  assert.equal(second.pending.missionId,'recover');
  assert.notEqual(second.pending.battleSeed,offerSeed);
  assert.equal(second.pending.units[0].hp,next.roster.ira.hp);
});

test('battle identity distinguishes divergent squads without re-rolling the encounter',()=>{
  const a=startFord(['ira']);const d=startFord(['olin']);
  assert.equal(a.pending.battleSeed,d.pending.battleSeed);
  assert.notEqual(a.pending.battleId,d.pending.battleId);
  const result=resultFord(a);
  assert.throws(()=>run(d,{type:'settle',result}),{code:'WRONG_BATTLE'});
});

test('invalid battle payloads are rejected transactionally',()=>{
  const state=startFord(), result=resultFord(state), pristine=JSON.stringify(state);
  assert.ok(result);
  for(const edit of [
    r=>r.units.pop(),
    r=>r.units[1].id=r.units[0].id,
    r=>r.units[0].id='someone-else',
    r=>r.units[0].armorLeft=9999,
    r=>r.units[0].hp=11,
    r=>{r.units[0].hp=0;r.units[0].dead=false;},
    r=>r.units[0].marks.push('not-a-mark'),
    r=>r.loot.push({itemId:'buckle',qty:1}),
    r=>r.loot[0].qty=2,
    r=>r.progress.done=999,
    r=>r.progress.total=1
  ]){
    const malformed=changed(result,edit);
    assert.throws(()=>run(state,{type:'settle',result:malformed}),{code:'INVALID_RESULT'});
    assert.equal(JSON.stringify(state),pristine);
  }
  assert.throws(()=>run(state,{type:'settle',result:{...result,offerId:'first-recover'}}),{code:'WRONG_BATTLE'});
});

test('save versions and inconsistent ledgers are rejected without changing the existing good save',()=>{
  let state=startFord();
  state=run(state,{type:'settle',result:resultFord(state)});
  const good=c.exportSave(state);
  const doc=JSON.parse(good);
  assert.deepEqual(c.importSave(good),state);
  for(const field of ['version','rules','data'])
    assert.throws(()=>c.importSave(JSON.stringify({...doc,[field]:777})),{code:'SAVE_VERSION'});
  const invalid=[
    x=>x.state.completed[0].payout=-1,
    x=>x.state.completed.push(x.state.completed[0]),
    x=>x.state.trials.ira={stat:'resolve',revealed:[10,10],useful:true},
    x=>x.state.roster.ira.stats.resolve=42,
    x=>x.state.place='__proto__',
    x=>x.state.serials.battle=0,
    x=>x.state.report='arbitrary-report',
    x=>x.state.pending={},
    x=>x.state.roster.ira.startSlot=x.state.roster.olin.startSlot
  ];
  for(const manipulate of invalid) {
    const bad=JSON.stringify(changed(doc,manipulate));
    assert.throws(()=>c.importSave(bad),{code:'SAVE_FORMAT'});
    assert.equal(c.exportSave(state),good);
  }
});

test('three-group result really carries wounds, spent armor, and loot into the mill encounter',()=>{
  let state=startFord(), fight=b.create(state.pending);
  while(!b.result(fight)&&fight.step<200){
    const choices=b.legal(fight);
    const cmd=fight.side==='enemy'?b.choose(fight):
      choices.find(c=>c.type==='move'&&c.to==='D3')||
      choices.find(c=>c.type==='attack')||choices.find(c=>c.type==='guard')||choices[0];
    fight=b.dispatch(fight,cmd);
  }
  const result=b.result(fight);
  assert.equal(result.outcome,'win');
  assert.equal(result.progress.done,3);
  assert.ok(result.units.some(x=>x.injury==='wound'));
  const settled=run(state,{type:'settle',result});
  assert.equal(settled.gold,34);
  assert.equal(settled.cargo.buckle,1);
  assert.equal(settled.cargo.salvage,1);
  assert.equal(settled.rations,14);
  const reopened=run(save(settled),close,recover,tick(4),begin);
  for(const entry of reopened.pending.units){
    const fromPrevious=result.units.find(x=>x.id===entry.id);
    assert.deepEqual([entry.hp,entry.equipment.durability,entry.injury],[fromPrevious.hp,fromPrevious.armorLeft,fromPrevious.injury]);
  }
});
