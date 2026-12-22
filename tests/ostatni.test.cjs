'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const F=require('../app/flow.cjs'),H=require('../app/briefing.cjs'),B=require('../campaign/core.cjs');
const archive=require('./diag/cena-odwrotu.cjs');

test('Pomoc jest odczytem aktualnego pola. Każda z ośmiu prac zachowuje własny cel i zegar.',()=>{
 const {start,stages}=require('./region.cjs').region();
 const expect={'first-recover':/B3.+C1/,'sealed-recovery':/B4.+G5/,'salt-return':/B5.+B1/};
 for(const [i,stage] of stages.entries()){
  let g=i?F.recover(stages[i-1].save):F.open(B.create(start));
  for(const cmd of stage.orders){
   g=F.transition(g,cmd);if(g.battle)break;
  }
  const snap=JSON.stringify(g),text=H.sections(g,false,F.retreatLines);
  a.match(text[0][1],expect[stage.label]||(/toll/.test(stage.label)?/D2.+D6/:/D3/));
  a(text[0][0].includes('/'+(expect[stage.label]?7:5)));
  a(!JSON.stringify(text).includes('F2–F6'));a.equal(snap,JSON.stringify(g));
 }
});
test('Pomoc w czynnej umowie: cena jak w potwierdzeniu lub brak wypłaty dla pomocy lokalnej',()=>{
 for(const {key,save,orders} of archive.cases()){
  const g=archive.replay(save,orders),text=H.sections(g,true,F.retreatLines);
  for(const line of F.retreatLines(g))a(text[1][1].includes(line));
  if(key==='pomoc'){a.match(text[0][1],/C4/);a.match(text[3][1],/co najmniej 2 godz/);}
  if(key==='pakunek'){a.match(text[0][1],/B3.+C1/);a.doesNotMatch(JSON.stringify(text),/F2–F6/);}
  if(key==='start'){a.match(text[0][1],/F2–F6/);a.match(text[0][0],/1\/8/);}
 }
 a.deepEqual([1,3,4,6,7,8].map(n=>B.hoursForBattle(n)),[1,1,2,2,3,3]);
});
test('Ostatnia dostawa, nie zgadywanie z limitu. Po imporcie tylko trwały zegar.',()=>{
 const {result,receipt}=require('./diag/ostatni-krok.cjs').run();
 const restored=F.recover(B.exportSave(result));
 a.equal(H.line(restored,result.completed.at(-1)),'R7 · czas: +3 godz. (42 → 45)');
 a.match(receipt,/Oba pakunki oddane/);a.doesNotMatch(receipt,/Koniec czasu/);
});

