'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const {loadG4, startFord} = require('../tools/przeprawa-runtime.cjs');
const {createSession} = require('../tools/cli.cjs');
const {counter, delta, trace, distribution} = require('../tools/pomiar-g4-zagrozenie.cjs');
const {asLines, withoutLine, firstWitness, snapshotProof} = require('../tools/pomiar-g4-ciosy.cjs');
const {onScreen} = require('../tools/pomiar-g4-ciosy-ekran.cjs');

const load=loadG4(), A=load('../battle/core.cjs'), field=load('../battle/field.cjs'), C=load('../battle/convoy.cjs');
const F=load('../app/flow.cjs'), {percent,derive}=load('../shared/rules.cjs');
const order=['lena','miran','ira'];

function start() {
  return startFord(load,{seed:246013,name:'Pierwsza przeprawa',recruit:'ira'});
}
function arrange({round=4, closed=false, extra=false, reserve=false, hp=6}={}) {
  const game=start(), b=game.battle;
  b.round=round;b.side='enemy';
  b.convoy.families=[{no:1,at:'C3',done:false}];
  if(!reserve)b.convoy.reserveUnit=null;
  b.units=b.units.filter(u=>['lena','foe:0',...(extra?['miran']:[])].includes(u.id));
  const harm=A.unit(b,'lena'), foe=A.unit(b,'foe:0');
  harm.hp=hp;harm.at=closed?'G7':'C4';harm.equipment.durability=0;harm.ready=false;
  foe.at=closed?'I1':'D4';foe.ready=true;
  if(extra){
    const ally=A.unit(b,'miran');
    ally.at='B4';ally.ready=true;ally.stress=0;
  }
  return {game,b,harm,foe};
}
function attackFixture({hp=6,extra=true,miss=false}={}) {
  const ready=arrange({hp,extra});
  const {b,foe,harm}=ready;
  const order=A.legal(b).find(c=>c.type==='attack'&&c.actor===foe.id&&c.target===harm.id);
  assert(order,'Kontrola ma legalny cios.');
  const {odds}=A.preview(b,order);
  const seed=Array.from({length:1024},(_,i)=>derive(246013,'fixture:'+i))
    .find(s=>miss?percent(s).value>=odds.full+odds.graze:percent(s).value<odds.full);
  assert(seed,'Jawne ziarno dla konkretnej gałęzi testowej.');
  b.seed=seed;
  return {...ready,order};
}
function observe(b,order) {
  const meter=counter({A,field},b), next=A.dispatch(b,order);
  meter.record(b,order,next);
  return {next,result:meter.result()};
}

test('a: legalne trafienie najemnika liczy cios, utratę PŻ i świeżą ranę, bez automatycznego upadku', () => {
  const {b,order}=attackFixture({hp:7});
  const {next,result:r}=observe(b,order);
  const fresh=delta(b,next).find(e=>e.type==='attack');
  assert.equal(fresh.hit,'full');
  assert(fresh.effect.hp>0);
  assert.equal(r.merc,1);
  assert.equal(r.hp,fresh.effect.hp);
  assert.equal(r.wounds,1);
  assert.equal(r.downs,0);
  assert.equal(r.strikeRounds,1);
  assert.equal(r.first,4);
  assert.equal(r.idleRounds,0);
});

test('a2: chybienie jest wykonanym ciosem bez rany i upadku', () => {
  const {b,order}=attackFixture({miss:true});
  const {result:r}=observe(b,order);
  assert.equal(r.merc,1);
  assert.equal(r.misses,1);
  assert.equal(r.hp,0);
  assert.equal(r.wounds,0);
  assert.equal(r.downs,0);
  assert.equal(r.hits[0].hit,'miss');
});

test('upadek po ciosie i skutek na sąsiedzie są zdarzeniami silnika, nie dodatkowym atakiem', () => {
  const {b,order}=attackFixture({hp:1});
  const {next,result:r}=observe(b,order);
  const fresh=delta(b,next).find(e=>e.type==='attack');
  assert(fresh.effect.down);
  assert(fresh.effect.shaken.includes('miran'));
  assert.equal(r.merc,1);
  assert.equal(r.downs,1);
  assert.equal(r.wounds,0);
  assert.equal(r.stress,fresh.effect.stress+fresh.effect.shaken.length);
  assert.equal(A.unit(next,'lena').at,A.unit(b,'lena').at);
});

test('b: wróg bez legalnego celu wykonuje zwykłą osłonę; bez zajętego kroku to runda bierna', () => {
  const {b,foe}=arrange({closed:true});
  assert(!A.legal(b).some(c=>c.type==='attack'));
  const {result:r}=observe(b,{type:'guard',actor:foe.id});
  assert.equal(r.merc,0);
  assert.equal(r.enemyRounds,1);
  assert.equal(r.idleRounds,1);
  assert.equal(r.first,null);
});

test('zajęty krok: legalny ruch wroga zmienia projekcję; dopiero familyWait rejestruje blokadę', () => {
  const {b,foe,harm}=arrange({closed:true});
  const need=C.preview(b)[0].choices.find(c=>c.reason==='escort');
  assert(need);
  harm.at=field.edges[need.at].find(x=>x!==b.convoy.families[0].at&&!field.terrain(b).blocked.includes(x));
  harm.guarding=true;harm.escortRound=b.round;
  foe.at=field.edges[need.at].find(x=>x!==harm.at&&x!==b.convoy.families[0].at&&!field.terrain(b).blocked.includes(x));
  const move=A.legal(b).find(c=>c.actor===foe.id&&c.to===need.at&&c.type==='move');
  assert(move,'Przygotowany krok wroga jest legalny.');
  assert.equal(C.preview(b)[0].choices.find(c=>c.at===need.at)?.reason,undefined);
  const meter=counter({A,field},b), moved=A.dispatch(b,move);
  meter.record(b,move,moved);
  assert.equal(C.preview(moved)[0].choices.find(c=>c.at===need.at)?.reason,'enemy');
  assert.equal(meter.result().blocks.length,0);
  const rest={type:'guard',actor:foe.id}, next=A.dispatch(moved,rest);
  meter.record(moved,rest,next);
  const r=meter.result();
  assert(r.blocks.some(x=>x.family===1&&x.occupied.some(c=>c.at===need.at&&c.foe===foe.id)));
  assert.equal(r.merc,0);
  assert.equal(r.idleRounds,0);
});

test('zwykłe wejście rezerwy jest notowane, ale nie staje się ciosem', () => {
  const {b,foe}=arrange({round:3,closed:true,reserve:true});
  const {next,result:r}=observe(b,{type:'guard',actor:foe.id});
  assert.equal(next.round,4);
  assert.deepEqual(r.arrivals.map(x=>x.round),[4]);
  assert.equal(r.merc,0);
  assert.equal(r.strikeRounds,0);
});

test('c: w dzisiejszym G4 rodzina nie jest legalnym celem ani nie może zginąć od ciosu; ostatni najemnik może', () => {
  const {b,foe,order}=attackFixture({hp:1,extra:false});
  const wanted={type:'attack',actor:foe.id,target:'family:1'};
  assert(!A.legal(b).some(c=>c.target===wanted.target));
  assert.throws(()=>A.dispatch(b,wanted),/BATTLE_ORDER/);
  const {next,result:r}=observe(b,order);
  assert.equal(next.convoy.families[0].no,1);
  assert.equal(r.families,0);
  assert.equal(r.lost,0);
  assert.equal(r.downs,1);
  assert.deepEqual(r.end,{outcome:'loss',reason:'noEscort',cause:'wrog',stranded:3});
});

test('d: upływ czasu przy stojącym przeciwniku nie jest porażką od ciosu', () => {
  const {b,foe}=arrange({round:8,closed:true});
  const {result:r}=observe(b,{type:'guard',actor:foe.id});
  assert.equal(r.merc,0);
  assert.equal(r.idleRounds,1);
  assert.deepEqual(r.end,{outcome:'loss',reason:'dusk',cause:'inne',stranded:3});
});

test('e: to samo ziarno i plan dają identyczne zdarzenia, przyczyny i liczby', () => {
  const args=[{load},1930174656,order,'N-S'];
  assert.deepEqual(trace(...args),trace(...args));
  assert.deepEqual(distribution([null,1,2,4]),{median:2,min:1,max:4,without:1});
  assert.deepEqual(distribution([null]),{median:null,min:null,max:null,without:1});
});

test('świadek ciosu pomija tury wroga i nie cofa się ze stanu gracza ani końca',()=>{
  const frames=[
    {id:2,battle:true,terminal:true,round:4},
    {id:3,battle:true,terminal:false,round:4},
    {id:4,battle:true,terminal:true,round:5},
    {id:5,battle:true,terminal:true,round:5},
    {id:6,battle:true,terminal:false,round:5},
    {id:7,battle:false,terminal:true,round:5},
  ];
  assert.equal(firstWitness({id:3},frames),frames[2]);
  assert.equal(firstWitness({id:4},frames),frames[2]);
  assert.equal(firstWitness({id:6},frames),frames[5]);
});
function visibilityFixture(){
  const replay=trace({load},246013,order,'N-S',true);
  const hit=replay.hits.find(e=>e.id===27);
  assert.equal(hit.actorName,'Płotka');
  assert.equal(hit.targetName,'Ira');
  assert.equal(hit.round,4);
  const proof=snapshotProof(load,[hit],replay.frames,'246013/N-S');
  const event=proof.browser[0].events[0];
  assert.equal(event.witness,'następna runda');
  assert.equal(proof.formatted[0].witnessRound,5);
  return {event,browser:proof.browser,proof};
}
test('f: usunięcie rzeczywistej linii CLI w pierwszym stanie kolejnej rundy daje 1 → 0', () => {
  const {event,browser,proof}=visibilityFixture();
  const printed=createSession(browser[0].game,load,true).show();
  assert.equal(asLines(printed,event).length>0,true);
  assert.equal(asLines(withoutLine(printed,event),event).length>0,false);
  assert.deepEqual(proof.control,{key:'246013/N-S/27',witness:'następna runda',before:1,after:0});
});

const availableChrome=!!process.env.CHROMIUM||fs.existsSync('/usr/bin/google-chrome')||
  fs.existsSync('/opt/google/chrome/google-chrome')||fs.existsSync('/usr/bin/chromium');
test('g: natywne Chromium nie widzi ciosu po ukryciu etykiety CSS w pierwszym stanie kolejnej rundy', {skip: !availableChrome}, async()=>{
  const {browser}=visibilityFixture();
  const measured=await onScreen(load,browser);
  assert.deepEqual(measured.frames,[{key:browser[0].key,matches:['246013/N-S/27']}]);
  assert.deepEqual(measured.control,{key:'246013/N-S/27',witness:'następna runda',before:1,after:0});
});

test('wydruk końca musi zawierać sprawcę, cel i skutek tego samego ciosu',()=>{
  const {event}=visibilityFixture();
  const end={...event,ending:true,pinned:false};
  assert.equal(asLines(event.plain,end).length,1);
  for(const part of ['Płotka','Irę','2 punkty pancerza']){
    assert.ok(event.plain.includes(part));
    assert.equal(asLines(event.plain.replace(part,'?'),end).length,0);
  }
});

test('część 0: wszystkie 84 stare pełne listy rozkazów i wyniki są takie jak legacy', ()=>{
  const {run,publicView}=require('../tools/pomiar-g4.cjs');
  const {matrix}=require('../tools/pomiar-g4-decyzje.cjs');
  let verified=0;
  const rows=matrix({load,start:startFord,publicView},{
    legacy(...args){verified++;return run(...args);}
  });
  assert.equal(verified,84);
  assert.equal(rows.length,112);
});

test('część 0: jeden uszkodzony bajt zapisu nie rusza domyślnego npm, lecz blokuje --marsz',()=>{
  const {spawnSync}=require('node:child_process'),{join,resolve}=require('node:path'),{tmpdir}=require('node:os');
  const src=resolve(__dirname,'..'), temp=fs.mkdtempSync(join(tmpdir(),'najemnicy-marsz-proba-'));
  const work=join(temp,'source');
  try {
    fs.mkdirSync(work);
    for(const name of ['app','art','battle','campaign','platform','shared','tools','warianty','package.json']){
      fs.cpSync(join(src,name),join(work,name),{recursive:true});
    }
    for(const name of ['badania/g4/odtworz/B4N','badania/g4/pomiar-decyzji']){
      fs.mkdirSync(join(work,name),{recursive:true});
      fs.cpSync(join(src,name),join(work,name),{recursive:true});
    }
    const run=(extra=[])=>spawnSync(process.env.npm_execpath?process.execPath:(process.platform==='win32'?'npm.cmd':'npm'),
      [...(process.env.npm_execpath?[process.env.npm_execpath]:[]),'run','pomiar:g4','--',...extra],
      {cwd:work,encoding:'utf8',timeout:30000,windowsHide:true,shell:!process.env.npm_execpath&&process.platform==='win32'});
    const good=run();
    assert.equal(good.status,0,good.stderr);
    assert.doesNotMatch(good.stdout,/^MARSZ:/m);
    const data=join(work,'badania/g4/pomiar-decyzji/marsz-3cbb97fb.json');
    const bytes=fs.readFileSync(data), needle=Buffer.from('"groups": ');
    const i=bytes.indexOf(needle)+needle.length;
    assert(i>=needle.length&&bytes[i]>=48&&bytes[i]<=51);
    bytes[i]=bytes[i]===48?49:48;
    fs.writeFileSync(data,bytes);
    const noMarch=run();
    assert.equal(noMarch.status,0,noMarch.stderr);
    assert.equal(noMarch.stdout,good.stdout);
    const withMarch=run(['--marsz']);
    assert.equal(withMarch.status,1,withMarch.stderr);
    assert.match(withMarch.stderr,/Zapis wyników marszu ma inną sumę/);
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
});

test('realne wejście w kontakt lub zajęcie śladu może ograniczyć ruch najemnika bez wykonania ciosu',()=>{
  const {b,harm,foe}=arrange({extra:true});
  harm.ready=true;harm.at='C4';foe.at='E4';
  b.traces=[{id:'śląd-testowy',owner:'miran',start:'D4',end:'C4',capacity:10,expires:5}];
  assert.equal(field.tied(b,harm),false);
  assert(field.readyPaths(b,harm).some(t=>!t.reason));
  const cmd=A.legal(b).find(c=>c.actor===foe.id&&c.type==='move'&&c.to==='D4');
  assert(cmd,'Wróg musi mieć legalny ruch w kontakt.');
  const {next,result:r}=observe(b,cmd);
  assert(field.tied(next,A.unit(next,harm.id)));
  assert.equal(r.merc,0);
  assert.equal(r.idleRounds,0);
  const body=r.restrictions.find(x=>x.target===harm.id);
  assert(body.lost.length);
  assert.deepEqual(body.closed,['śląd-testowy']);
});
