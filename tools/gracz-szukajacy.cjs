'use strict';
// Szukający układa legalne ruchy i działania na podstawie jawnych pozycji, celu i prognoz.
// Z góry ograniczona lista łączy K-T, plan 4 oraz najlepsze odrębne opcje osłony, uderzenia i ratunku.
// Każdy kandydat ma tyle samo niezależnych dogrywek, z własnymi ziarnami z jawnego ziarna szukającego.
// W dogrywkach wrogowie używają A.choose, a kopia zna skład rezerwy przed wejściem; to dwie granice porównania z człowiekiem.
// Alternatywę dla K-T dopuszcza jawna bramka wiarygodnej przewagi; potem porównujemy pełne przeprawy bez zabitych, grupy i pozostałe PŻ.

const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {publicView}=require('./pomiar-g4.cjs');
const {plan4}=require('./pomiar-g4-decyzje.cjs');
const {startFord}=require('./przeprawa-runtime.cjs');
const baseline=require('../badania/g4/odtworz/B4N/naive.cjs');

const budget=Object.freeze({candidates:4,rollouts:9});
const familywise=0.05;
const maximumActivations=24;
const searchSeed=0x47ca3551;
const moveTypes=new Set(['move','disengage','pasteMove','return']);
const same=(a,b)=>isDeepStrictEqual(a,b);
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const commands=p=>[p.move,p.action].filter(Boolean);

function engine(load){
  const rng=load('../shared/rules.cjs');
  return {A:load('../battle/core.cjs'),B:load('../campaign/core.cjs'),
    C:load('../battle/convoy.cjs'),field:load('../battle/field.cjs'),rng,
    name:load('../app/pl.json').defaultName};
}
// Enumerate property names, not property values: even a getter on the real
// generator state cannot be called from the search procedure.
function forkBattle(b, seed) {
  assert(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'Niepoprawne ziarno kopii.');
  const safe=Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
  return structuredClone({...safe,seed});
}
function nativeScore(A,b) {
  const result=A.result(b);
  assert(result,'Ocena wymaga rozliczonej dogrywki.');
  return [Number(result.progress.done===3&&!result.units.some(u=>u.dead)),
    result.progress.done,sum(result.units.map(u=>u.hp))];
}

function kt(e,b,order) {
  const v=publicView(e,b,order);
  return baseline.decide(v,'K-T',baseline.assign(v,'K-T',null));
}
function rolloutPick(e,b,order) {
  return kt(e,b,order);
}
function playEnd(e,b,order,start) {
  const {A}=e;
  for(const cmd of start){
    if(b.outcome)return nativeScore(A,b);
    b=A.dispatch(b,cmd);
  }
  while(!b.outcome){
    assert(b.step<120,'Przekroczono budżet 120 natywnych rozkazów dogrywki.');
    if(b.side==='enemy')b=A.dispatch(b,A.choose(b));
    else {
      const seq=commands(rolloutPick(e,b,order));
      assert(seq.length,'Polityka dogrywki nie wydała rozkazu.');
      for(const cmd of seq){if(!b.outcome)b=A.dispatch(b,cmd);}
    }
  }
  return nativeScore(A,b);
}

const coord=(u,v,d)=>u&&v?d(u,v):99;
function rankOptions(e,b,order,seed){
  const {A,field,rng}=e, view=publicView(e,b,order), dist=field.dist;
  const family=view.groups.filter(x=>x.step&&x.status==='escort');
  const urgent=view.groups.filter(x=>x.step&&['escort','available'].includes(x.status));
  const foes=field.standing(b,'enemy'), ordinal=v=>order.indexOf(v);
  const legal=A.legal(b).filter(c=>c.actor===view.actor.id);
  const rows=[];
  function add(state,seq){
    const cmd=seq.at(-1), actor=A.unit(state,cmd.actor), old=A.unit(b,cmd.actor);
    const cover=urgent.filter(g=>dist(actor.at,g.step)<=1).length;
    const required=family.filter(g=>dist(actor.at,g.step)<=1).length;
    const escortDistance=Math.min(20,...urgent.map(g=>dist(actor.at,g.step)));
    const threatDistance=Math.min(20,...foes.map(g=>dist(actor.at,g.at)));
    const kind=cmd.type;
    let rating=0;
    if(kind==='attack'){
      const cast=A.preview(state,cmd), target=A.unit(state,cmd.target);
      for(const h of ['full','graze']){
        const eff=cast.effects[h];
        rating+=cast.odds[h]*(eff.hp*2+eff.armor/2+Number(eff.down)*10)/100;
      }
      rating+=2+Number(target.hp<=3);
    } else if(kind==='guard') rating=required*7+cover*2-escortDistance*.25;
    else if(kind==='rescue') rating=12;
    else if(!moveTypes.has(kind))rating=4;
    // Use only visible occupants, projected steps, legal actions and odds.
    rating-=Math.max(0,coord(old.at,actor.at,dist))*.01;
    rows.push({seq,kind,rating,required,cover,ordinal:ordinal(cmd.actor),
      tie:[escortDistance,threatDistance,seq.length,actor.at,cmd.target||''].join('/')});
  }
  for(const [i,cmd] of legal.entries()){
    if(!moveTypes.has(cmd.type)){add(b,[cmd]);continue;}
    const next=A.dispatch(forkBattle(b,rng.derive(seed,'ruch/'+b.step+'/'+i)),cmd);
    // Some legal moves consume an activation; don't invent a follow-up.
    if(!next.outcome&&next.side==='player'&&next.round===b.round&&next.active===cmd.actor){
      const after=A.legal(next).filter(x=>x.actor===cmd.actor&&!moveTypes.has(x.type));
      for(const second of after)add(next,[cmd,second]);
    }else add(next,[cmd]);
  }
  rows.sort((x,y)=>y.rating-x.rating||x.ordinal-y.ordinal||x.tie.localeCompare(y.tie));
  return rows;
}

function shortlist(e,b,order,seed,cap) {
  const view=publicView(e,b,order), short=[];
  const push=seq=>{
    if(seq?.length&&!short.some(s=>same(s,seq))&&short.length<cap)short.push(seq);
  };
  push(commands(kt(e,b,order)));
  const list=rankOptions(e,b,order,seed);
  const rescue=list.find(x=>x.kind==='rescue');
  const cover=list.find(x=>x.kind==='guard'&&x.required);
  if(rescue)push(rescue.seq);
  if(cover)push(cover.seq);
  push(commands(plan4(view)));
  for(const row of list)push(row.seq);
  assert(short.length,'Brak zgodnych kandydatur dla strony gracza.');
  return short;
}

function sampleSeed(e, seed, step, candidate, index, count, blocked) {
  // Stratification balances the first *simulated* roll. Neither the search
  // nor the ranker ever reads the seed of the battle being played.
  const min=Math.floor(100*index/count), max=Math.floor(100*(index+1)/count);
  for(let retry=0;retry<10000;retry++){
    const key=['dogrywka',step,candidate,index,retry].join('/');
    const n=e.rng.derive(seed,key), first=e.rng.percent(n).value;
    if(first>=min&&first<max&&!blocked.has(n)){blocked.add(n);return n;}
  }
  throw Error('Nie udało się przydzielić niezależnego ziarna dogrywki.');
}
// One-sided Fisher tail for two independent samples of equal size.
function combinations(n,k){
  if(k<0||k>n)return 0;
  let v=1;k=Math.min(k,n-k);
  for(let i=1;i<=k;i++)v=v*(n-k+i)/i;
  return v;
}
function evidence(alternative, incumbent, n){
  const made=alternative+incumbent, total=combinations(2*n,n);
  let probability=0;
  for(let i=alternative;i<=Math.min(n,made);i++){
    probability+=combinations(made,i)*combinations(2*n-made,n-i)/total;
  }
  return probability;
}
const compare=(a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2];
function chooseActivation(e,b,order,{seed=searchSeed,limits=budget}={}) {
  assert.equal(b.side,'player');
  assert(!b.active&&!b.outcome,'Szukający wybiera pełną aktywację przed ruchem.');
  assert(Number.isInteger(limits.rollouts)&&limits.rollouts>=1&&limits.rollouts<=100);
  assert(Number.isInteger(limits.candidates)&&limits.candidates>=2);
  const all=shortlist(e,b,order,seed,limits.candidates), used=new Set();
  let best=null, score=null, reference=null;
  const cutoff=familywise/(maximumActivations*(limits.candidates-1));
  for(const [i,pick] of all.entries()){
    const tally=[0,0,0];
    for(let j=0;j<limits.rollouts;j++){
      const dice=sampleSeed(e,seed,b.step,i,j,limits.rollouts,used);
      const value=playEnd(e,forkBattle(b,dice),order,pick);
      for(let k=0;k<tally.length;k++)tally[k]+=value[k];
    }
    if(reference===null){reference=tally; best=pick;score=tally;continue;}
    if(tally[0]>reference[0]&&evidence(tally[0],reference[0],limits.rollouts)<=cutoff&&compare(tally,score)>0){
      best=pick;score=tally;
    }
  }
  return best;
}

function play(e,g,order,{player='szukający',seed=searchSeed,limits=budget,rolls,onCommand}={}){
  const {A,B}=e;
  let b=rolls===undefined?g.battle:forkBattle(g.battle,rolls);
  const orders=[], activations=[];
  function issue(cmd){
    const before=b;
    b=A.dispatch(b,cmd);
    orders.push(cmd);
    if(onCommand)onCommand(before,b,cmd);
  }
  while(!b.outcome){
    assert(b.step<120,'Przekroczono limit adaptera 120 rozkazów.');
    if(b.side==='enemy'){issue(A.choose(b));continue;}
    const seq=player==='szukający'?chooseActivation(e,b,order,{seed,limits}):
      commands(player==='P4'?plan4(publicView(e,b,order)):kt(e,b,order));
    const info={round:b.round,actor:seq[0].actor,foes:e.field.standing(b,'enemy').length>0,
      beforeReserve:Boolean(e.C.reserve(b)),commands:seq};
    for(const cmd of seq)if(!b.outcome)issue(cmd);
    activations.push(info);
  }
  const campaign=B.dispatch(g.campaign,{type:'settle',result:A.result(b)});
  const end=campaign.completed.at(-1), groups=end.progress.done;
  const win=groups===3&&!end.units.some(u=>u.dead);
  assert.deepEqual([Number(win),groups],nativeScore(A,b).slice(0,2),'Wynik dogrywki nie odpowiada natywnemu rozliczeniu tego wariantu.');
  return {groups,win,end,orders,activations};
}
function start(load,e,seed,order){
  const g=startFord(load,{seed,name:e.name,recruit:order[2],hourly:true});
  assert.deepEqual(e.field.standing(g.battle,'player').map(u=>u.id).sort(),[...order].sort());
  return g;
}

module.exports={budget,searchSeed,engine,forkBattle,chooseActivation,play,start,evidence};
