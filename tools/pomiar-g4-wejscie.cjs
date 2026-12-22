'use strict';

// The #17 capture seals the full bytes of its policy/adapter modules. Keep
// them unchanged: this entry selects the live benchmark and only optionally
// uses its already existing March output path. No archived code is executed.
const assert=require('node:assert/strict');
const {measure,publicView}=require('./pomiar-g4.cjs');
const {loadG4,startFord}=require('./przeprawa-runtime.cjs');
const {startOffer}=require('./pomiar-g4-oferta.cjs');
const {matrix,arms,sets,line4}=require('./pomiar-g4-decyzje.cjs');
const {measureChoice}=require('./pomiar-g4-wybor.cjs');
const seeds=require('./pomiar-g4-ziarna.json');

const tags=[['najlepszy','K-T'],['naiwny','N-S'],['wszyscy atakują najbliższego','P']];
function argumentsFor(argv){
  const out={};
  for(let i=0;i<argv.length;i++){
    const flag=argv[i];
    if(Object.hasOwn(out,flag))throw Error('Powtórzona opcja '+flag+'.');
    if(flag==='--marsz'){out[flag]=true;continue;}
    const value=argv[++i];
    if(!['--marsz-repo','--oferta'].includes(flag)||!value||value.startsWith('--')){
      throw Error('Użycie: npm run pomiar:g4 -- [--oferta <id>] [--marsz | --marsz-repo <katalog>].');
    }
    out[flag]=value;
  }
  if((out['--marsz']||out['--marsz-repo'])&&out['--oferta']&&out['--oferta']!=='first-ford'){
    throw Error('Porównanie marszu dotyczy tylko first-ford.');
  }
  if(out['--marsz']&&out['--marsz-repo'])throw Error('Wybierz --marsz albo --marsz-repo.');
  return out;
}

function oldRows(rows){
  return sets.flatMap(set=>tags.map(([plan,arm])=>{
    const starts=rows.filter(r=>r.set===set&&r.plan===arm);
    return {plan,set,seeds:seeds[set].length,starts:starts.length,
      wins:starts.filter(r=>r.win).length,groups:starts.reduce((a,s)=>a+s.groups,0)};
  }));
}
function printOld(rows){
  const heading=['Plan','Zbiór ziaren','Liczba ziaren','Wygrane','Średnio przeprowadzone grupy rodzin'];
  const rowsWithHeading=[heading,...rows.map(r=>[r.plan,r.set,String(r.seeds),r.wins+'/'+r.starts,
    (r.groups/r.starts).toFixed(2).replace('.',',')])];
  const widths=heading.map((_,i)=>Math.max(...rowsWithHeading.map(r=>r[i].length)));
  console.log(rowsWithHeading.map(row=>row.map((s,i)=>s.padEnd(widths[i])).join(' | ').trimEnd()).join('\n'));
  const [a,b,c,d,e,f]=rows.map(r=>r.wins+'/'+r.starts);
  console.log('WYNIK: najlepszy '+a+', naiwny '+b+', wszyscy atakują '+c+
    ' (testowe); najlepszy '+d+', naiwny '+e+', wszyscy atakują '+f+' (holdout)');
}
function lineChoices(rows){
  const pair=set=>arms.map(arm=>{
    const starts=rows.filter(r=>r.set===set&&r.plan===arm);
    const avg=key=>(starts.reduce((total,r)=>total+r.choices[key],0)/starts.length).toFixed(2);
    return arm+' '+avg('chosen')+'/'+avg('forced');
  }).join(', ')+' ('+set+')';
  return 'WYBOR: średnio z wyborem/wymuszone; '+sets.map(pair).join('; ');
}

function main(argv){
  const options=argumentsFor(argv), oferta=options['--oferta'];
  const alternative=oferta&&oferta!=='first-ford';
  const start=alternative?(load,opts)=>startOffer(load,{...opts,oferta}):startFord;
  const engine={load:loadG4(), start, publicView};
  const rows=matrix(engine,{measureChoices:measureChoice});
  const old=oldRows(rows);
  if(!alternative)assert.deepEqual(old,measure(),'Nowy odczyt zmienił wynik trzech starych planów.');
  console.log('K-T: rekrut osłania krok, a Lena i Miran szukają najbliższego wroga. N-S: osłania tylko Miran, pozostali atakują najbliższego.');
  console.log('P: wszyscy atakują najbliższego. Plan 4 po wybiciu widocznych wrogów podchodzi do rodzin i osłania krok. Żaden plan nie czyta przyszłych losowań.');
  console.log('Wygrana = trzy rodziny na drugim brzegu i nikt nie poległ. Każde ziarno rozegrano w dwóch składach.');
  if(oferta)console.log('Oferta: '+oferta);
  printOld(old);
  console.log(line4(rows));
  console.log(lineChoices(rows));
  // The normal measurement never loads this module or the historical JSON.
  if(options['--marsz']||options['--marsz-repo']){
    const {compareMarch,lineMarch}=require('./pomiar-g4-marsz.cjs');
    console.log(lineMarch(rows,compareMarch(rows,options['--marsz-repo'],engine,measureChoice)));
  }
}
if(require.main===module){
  try{main(process.argv.slice(2));}
  catch(error){console.error('Błąd pomiaru: '+error.message);process.exitCode=1;}
}
module.exports={main};
