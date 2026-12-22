'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {transition,open,recover}=require('../app/flow.cjs');
const A=require('../battle/core.cjs'),B=require('../campaign/core.cjs');
const {percent,roll,derive}=require('../shared/rules.cjs');
const key=x=>JSON.stringify(x);
for(const settlement of ['legacy','crew'])test(settlement+': first expedition replays identically across recovery and previews',()=>{
  let trace=[];
  function play(previewTimes,save){
    let game=open(B.create({settlement,name:'Rudy wóz',seed:246013}));
    const step=cmd=>{
      const before=key(game);const next=transition(game,cmd);
      assert.equal(key(game),before);game=next;
      if(save&&!game.battle&&(!game.campaign.travel||game.campaign.paused))game=recover(B.exportSave(game.campaign));
      trace.push(cmd);
    };
    step({type:'hire',id:'ira'});
    step({type:'accept',offerId:'first-ford'});
    while(game.campaign.travel)step({type:'tick',hours:1});
    step({type:'begin'});
    assert(game.battle.units.some(u=>u.id==='ira'));
    let count=0;
    while(game.battle){
      const b=game.battle,prior=key(b),legal=A.legal(b);
      const cmd=b.side==='enemy'?A.choose(b):b.round>1?legal.find(c=>c.type==='retreat'):legal.find(c=>c.type==='move'&&c.to==='D3'&&b.units.find(u=>u.id===c.actor)?.startSlot===0)||legal.find(c=>c.type==='guard');
      assert(cmd);
      for(let i=0;i<previewTimes;i++)for(const c of legal)A.preview(b,c);
      assert.equal(key(b),prior);step(cmd);assert(++count<60);
    }
    const post=game.campaign;
    assert.equal(post.completed.length,1);
    // A single round never reaches F in the new game. The old checkpoint on D3 did.
    const groups=settlement==='legacy'?1:0;
    assert.equal(post.completed[0].progress.done,groups);
    assert.equal(post.cargo.buckle||0,groups);
    if(settlement==='crew'){const {groups,...facts}=post.completed[0].fordSummary;assert.deepEqual(facts,{lastRound:2,clocked:0,cleared:0,stranded:3,enemyCleared:false});assert.deepEqual(groups,[]);}assert.equal(post.pending,null);
    const raw=B.exportSave(post);
    const after=recover(raw);
    assert.deepEqual(after,game);
    assert.throws(()=>transition(after,{type:'settle',result:{}}));
    const versioned=JSON.parse(raw);versioned.version+=1;
    assert.throws(()=>recover(JSON.stringify(versioned)));
    assert.equal(B.exportSave(post),raw);
    step({type:'closeReport'});step({type:'accept',offerId:'first-recover'});
    assert.equal(game.campaign.undertaking.offerId,'first-recover');
    const pause=recover(B.exportSave(game.campaign));
    assert(pause.campaign.paused);assert.equal(pause.campaign.hour,game.campaign.hour);
    assert.equal(pause.campaign.completed.length,1);
    return game;
  }
  const first=play(0,false), a=trace;trace=[];const second=play(2,true);
  assert.deepEqual(a,trace); assert.deepEqual(second,first);
});
test('discrete draw state and interval',()=>{
  for(const start of [0,1,7,0xffffffff,0xdeadbeef]){
    let seed=start;
    for(let i=0;i<1000;i++){
      const d=percent(seed);
      assert.equal(Number.isInteger(d.value),true);
      assert(d.value>=0&&d.value<100);
      assert.equal(d.seed>>>0,d.seed);assert.deepEqual(percent(seed),d);
      seed=d.seed;
    }
  }
  assert.notEqual(derive(1,'ford'),derive(1,'mill'));assert.notEqual(roll(0),0);
});

