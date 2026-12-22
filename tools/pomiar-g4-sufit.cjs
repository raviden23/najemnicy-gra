'use strict';

const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const {join,dirname,resolve}=require('node:path');
const {isDeepStrictEqual}=require('node:util');
const {loadG4,startFord}=require('./przeprawa-runtime.cjs');
const {publicView}=require('./pomiar-g4.cjs');
const {runPlan}=require('./pomiar-g4-decyzje.cjs');
const {engine,play,start,budget,searchSeed}=require('./gracz-szukajacy.cjs');
const seeds=require('./pomiar-g4-ziarna.json');

function firstDifference(left,right){
  const n=Math.max(left.length,right.length);
  for(let i=0;i<n;i++)if(!isDeepStrictEqual(left[i]?.commands,right[i]?.commands)){
    assert(left[i]&&right[i],'Ta sama lista rozkazów raz kończy bitwę, a raz nie.');
    assert.equal(left[i].round,right[i].round);
    assert.equal(left[i].foes,right[i].foes);
    assert.equal(typeof left[i].beforeReserve,'boolean','Brak stanu rezerwy przed różną aktywacją.');
    assert.equal(left[i].beforeReserve,right[i].beforeReserve);
    return {round:left[i].round,foes:left[i].foes,beforeReserve:left[i].beforeReserve,search:left[i],p4:right[i]};
  }
  return null;
}
function expected(log,set) {
  const old=/^WYNIK: najlepszy (\d+\/\d+), naiwny (\d+\/\d+), wszyscy atakują (\d+\/\d+) \(testowe\); najlepszy (\d+\/\d+), naiwny (\d+\/\d+), wszyscy atakują (\d+\/\d+) \(holdout\)$/m.exec(log);
  const p4=/^WYNIK4: plan 4 (\d+\/\d+) \(testowe\), (\d+\/\d+) \(holdout\)$/m.exec(log);
  assert(old&&p4,'Nie rozpoznano bieżących linii WYNIK i WYNIK4.');
  const h=set==='holdout';
  return {'K-T':old[h?4:1],'N-S':old[h?5:2],P:old[h?6:3],P4:p4[h?2:1]};
}
function baselineLog(){
  const read=spawnSync(process.execPath,['tools/pomiar-g4-wejscie.cjs'],
    {cwd:resolve(__dirname,'..'),encoding:'utf8',timeout:120000,windowsHide:true});
  assert.equal(read.status,0,read.stderr||String(read.error)||'Nie działa bieżący pomiar G4');
  return read.stdout;
}
function tally(rows,plan){return rows.filter(r=>r.plans[plan].win).length+'/'+rows.length;}

function measure(load,set='testowe',limits=budget){
  assert(['testowe','holdout'].includes(set));
  const e=engine(load), rows=[];
  for(const seed of seeds[set])for(const [crew,order] of Object.entries(seeds.sklady)){
    const plans={};
    let path4, pathKT;
    for(const plan of ['K-T','N-S','P','P4']){
      const acts=[];
      const arm=runPlan({load,start:startFord,publicView,observe:(_e,b,v,pick)=>{
        if(plan==='P4'||plan==='K-T')acts.push({round:b.round,actor:pick.actor,foes:v.foes.length>0,
          beforeReserve:Boolean(e.C.reserve(b)),commands:[pick.move,pick.action].filter(Boolean)});
      }},seed,order,plan);
      plans[plan]={win:arm.win,groups:arm.groups};
      if(plan==='P4')path4=acts;
      if(plan==='K-T')pathKT=acts;
    }
    const ours=play(e,start(load,e,seed,order),order,{limits});
    plans['szukający']={win:ours.win,groups:ours.groups};
    const first=ours.win&&!plans.P4.win?firstDifference(ours.activations,path4):null;
    assert(!ours.win||plans.P4.win||first,'Różne wyniki przy tej samej sekwencji.');
    const vsKT=firstDifference(ours.activations,pathKT);
    rows.push({set,seed,crew,plans,first,vsKT});
  }
  return rows;
}
function line(rows,set){
  return 'SUFIT (ślepy na rzut, zna skład rezerwy): szukający '+tally(rows,'szukający')+', K-T '+tally(rows,'K-T')+', P '+tally(rows,'P')+
    ', P4 '+tally(rows,'P4')+', naiwny '+tally(rows,'N-S')+' ('+set+')';
}
const describe=a=>a.commands.map(c=>[c.actor,c.type,c.target??c.to??c.parcel].filter(Boolean).join(' ')).join(', ');
function report(rows,summary,ms){
  const fmt=p=>p.groups+'/3'+(p.win?' wygrana':' bez pełnej bez poległych');
  return ['# Sufit G4','',summary,'',
    'Ziarno szukającego: '+searchSeed+'; budżet: do '+budget.candidates+' kandydatur, '+budget.rollouts+
    ' niezależne dogrywki na kandydaturę. Czas tego pomiaru wraz z kontrolą WYNIK: '+(ms/1000).toFixed(2)+' s.',
    'W dogrywkach wrogowie używają A.choose, a kopia zna zapisany skład rezerwy przed wejściem. Szukający nie czyta prawdziwego losowania. To ograniczony budżetem punkt odniesienia, nie optimum ani wynik gracza.',
    'Starty z co najmniej jedną inną aktywacją względem K-T: '+rows.filter(r=>r.vsKT).length+'/'+rows.length+'.',
    '', '| Zbiór, ziarno, skład | Szukający | K-T | P4 | Pierwsza inna aktywacja, gdy szukający jako jedyny z tych dwóch wygrywa | Przed wejściem rezerwy |',
    '|---|---|---|---|---|---|',...rows.map(r=>{
      const p=r.first;
      const witness=p?'R'+p.round+', wróg '+(p.foes?'obecny':'nieobecny')+'; '+describe(p.search)+' wobec '+describe(p.p4):'–';
      return '| '+[r.set+', '+r.seed+', '+r.crew,fmt(r.plans['szukający']),fmt(r.plans['K-T']),fmt(r.plans.P4),witness,
        p?(p.beforeReserve?'tak':'nie'):'–'].join(' | ')+' |';
    }),...(rows.some(r=>r.first?.beforeReserve)
      ? ['', 'Co najmniej jedna różnica mogła wynikać z wiedzy o rezerwie przed wejściem. To nie dowód przyczynowy.'] : [])].join('\n')+'\n';
}
function run(argv){
  assert(argv.length===0||argv.length===1&&argv[0]==='--holdout','Użycie: npm run pomiar:sufit -- [--holdout]');
  const set=argv.length?'holdout':'testowe', started=performance.now(), load=loadG4();
  const rows=measure(load,set), summary=line(rows,set), reference=expected(baselineLog(),set);
  for(const plan of ['K-T','P','P4','N-S']){
    assert.equal(tally(rows,plan),reference[plan],'Niezgodność standardowego planu '+plan+' z WYNIK/WYNIK4.');
  }
  const artifact=resolve('wyniki-kontroli/sufit'+(set==='holdout'?'-holdout':'')+'.md');
  fs.mkdirSync(dirname(artifact),{recursive:true});
  fs.writeFileSync(artifact,report(rows,summary,performance.now()-started));
  console.log(summary);
  if(set==='testowe')assert(rows.filter(r=>r.plans['szukający'].win).length>=rows.filter(r=>r.plans['K-T'].win).length,
    'Szukający nie osiągnął progu K-T; tabela: '+artifact);
}
if(require.main===module){try{run(process.argv.slice(2));}catch(e){console.error('Błąd sufitu: '+e.message);process.exitCode=1;}}
module.exports={firstDifference,expected,measure,line,report};
