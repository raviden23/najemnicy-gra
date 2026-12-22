'use strict';
const assert=require('node:assert/strict');
const {loadG4}=require('./przeprawa-runtime.cjs');
const adapter=require('./pomiar-g4-pary-adapter.cjs');
const {delta}=require('./pomiar-g4-zagrozenie.cjs');
const {policy}=require('./g4d-a-plan.cjs');
const K1=['lena','miran','ira'];
// Small, named public practice starts. No holdout and no inference.
const cases=[[36,3480686320],[246013,2362357141],[246017,126837383]];
function measure(e,g,rolls,kind){
  const copy={...g.battle,seed:rolls};let b=copy, cursor=rolls;
  const rollTrace=[];let playerOrders=0, leads=0, covers=0, interruptions=0, lateGuides=0, enemyBlows=0;
  while(!b.outcome){
    assert(b.step<120,'Gra nie kończy próby.');
    // The policy gets the public mechanical state without the stream.
    const {seed:ignored,...visible}=b;
    const c=b.side==='enemy'?e.A.choose(b):policy(e,visible,kind);
    assert(c,'Brak rozkazu.');
    if(b.side==='player'){
      playerOrders++;if(c.type==='lead'){leads++;if(!e.field.standing(b,'enemy').some(u=>u.ready))lateGuides++;}
      if(c.type==='coverAlly')covers++;
    }
    const after=e.A.dispatch(b,c);
    for(const ev of delta(b,after)){
      if(ev.type==='familyInterrupted')interruptions++;
      if(ev.type!=='attack')continue;
      const d=e.rng.percent(cursor);assert.equal(d.value,ev.roll);
      cursor=d.seed;rollTrace.push(ev.roll);
      if(e.A.unit(b,ev.actor)?.side==='enemy')enemyBlows++;
    }
    assert.equal(after.seed,cursor);
    b=after;
  }
  const end=e.A.result(b);
  return {win:end.progress.done===3&&!end.units.some(x=>x.dead),groups:end.progress.done,rollTrace,
    playerOrders,leads,covers,interruptions,lateGuides,enemyBlows};
}
function run(){
  const load=loadG4(), e=adapter.engine(load),H=load('../battle/busy-hands.cjs');
  const labels=['Ważenie','P4','R0','Zawsze prowadź','Prowadź po ruchach wroga'];
  const rows=cases.map(([seed,rolls])=>{
    const g=adapter.setup(load,e,seed,K1);g.battle=H.start(g.battle);
    const outcomes=[measure(e,g,rolls,'weigh'),adapter.play(e,g,K1,'P4',{rolls}),adapter.play(e,g,K1,'REAKCJA',{rolls}),measure(e,g,rolls,'lead-first'),measure(e,g,rolls,'late-first')];
    const shortest=Math.min(...outcomes.map(x=>x.rollTrace.length));
    for(const x of outcomes)assert.deepEqual(x.rollTrace.slice(0,shortest),outcomes[0].rollTrace.slice(0,shortest));
    return {seed,shortest,outcomes:outcomes.map(({win,groups,playerOrders,leads,covers,interruptions,lateGuides,enemyBlows})=>
      ({win,groups,playerOrders,leads,covers,interruptions,lateGuides,enemyBlows}))};
  });
  const pair=(i)=>{const a=[0,0,0,0];for(const row of rows){const [w,c]=[row.outcomes[0].win,row.outcomes[i].win];a[w?(c?0:1):(c?2:3)]++;}return a.join('/');};
  console.log('PARY A (obie/tylko ważenie/tylko kontrola/żadna): '+labels.slice(1).map((x,i)=>x+' '+pair(i+1)).join(' · '));
  console.log(JSON.stringify({labels,rows},null,2));
}
if(require.main===module)run();
module.exports={measure};
