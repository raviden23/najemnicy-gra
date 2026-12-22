'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('assert/strict');
const root=path.resolve(process.argv[2]||'.');process.argv[2]=root+'/dist/Najemnicy.html';
const base=path.resolve(process.argv[3]||'granice'),{launch,cp}=require(root+'/tests/rider.cjs'),{create}=require(root+'/tools/cli.cjs');
(async()=>{for(const n of ['ranny-raport','ranny-kurs','martwy-raport','stala-raport','pomoc-raport']){
 const d=path.join(base,n),file=d+'.json',q=await launch(d,{width:1152,height:648}),cli=create({load:file});
 try{await q.load(file);if(n==='ranny-kurs'){await q.c('deck');cli.step('deck');await q.wait('[data-worker=olin]');const workers=await q.p.locator('[data-worker]').allInnerTexts();a(!workers.some(s=>s.includes('· leczy')));a.doesNotMatch(cli.show(),/Izba · leczy|Izba · odzyskuje siły/);}
 else{await q.wait('[data-cp-scene=report]');const tags=await q.p.locator('[data-road-care]').evaluateAll(x=>x.map(e=>({person:e.closest('[data-cp-result-unit]').dataset.cpResultUnit,title:e.title,text:e.innerText})));
  a.deepEqual(tags.map(x=>x.person),n==='ranny-raport'?['olin']:n==='martwy-raport'?['miran']:[]);
  if(n==='ranny-raport'){a.match(await q.p.locator('[data-cp-result-unit=olin]').innerText(),/kontuzja/);a.match(tags[0].title,/bez urazu/);}
  a.equal(cli.show().includes('Ratunek · opieka w drodze'),tags.length>0);}
 await q.shot('kontrola');fs.writeFileSync(path.join(d,'cli.txt'),cli.show());
 }finally{await q.close();}
}})().catch(e=>{console.error(e);process.exitCode=1;});
