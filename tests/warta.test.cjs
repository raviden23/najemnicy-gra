'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {scenes,from}=require('./diag/warta/droga.cjs');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs'),F=require('../app/flow.cjs');
const preview=s=>B.preview(s,{type:'jobs'});
const ride=(i=0,setup=[])=>{
 let s=B.importSave(scenes[i].start);
 const act=(type,o={})=>s=B.dispatch(s,{type,...o});
 const wait=h=>{while(h--){if(s.paused)act('pause',{paused:false});act('tick',{hours:1})}};
 const stay=id=>act('swapHome',{join:null,stay:id});
 const view=()=>B.preview(s,{type:'jobs'});
 const launch=()=>{
   while(!B.preview(s,{type:'moveHome',to:'mill'}).canMove)act('houseRefuel');
   act('moveHome',{to:'mill',pause:true});
 };
 for(const id of setup)stay(id);
 return {act,wait,stay,view,launch,s:()=>s};
};

test('Warta · potwierdza ją wykonany ratunek w raporcie. Prowadzi obecny w domu ratownik, nie dowolna dodatkowa osoba',()=>{
 const p=ride(0,['lena','miran']),saved=p.s().completed[0];
 a.deepEqual(saved.units.filter(u=>u.marks.includes('rescued')).map(u=>u.id),['ira']);
 a(p.view().onRoad.known.includes('ira'));a.equal(p.view().onRoad.lead,null);
 p.launch();a.equal(p.view().tasks[0].reason,'road');p.wait(8);
 a.equal(p.s().roster.lena.hp,1);a.equal(p.s().home.place,'mill');
});
test('Warta · prawdziwe trzy pary; ten sam skład i termin po odstawieniu opieki, inne zdrowie',()=>{
 for(const q of scenes){
  const x=from(q,'ride'),y=from(q,'off');
  a.equal(x.entry.h,x.base.h+8);a(x.early&&y.early);
  a.deepEqual(x.mid.care.workers,[q.medic,'lena']);
  a.equal(x.mid.care.elapsed,4);a.equal(y.mid.care.reason,'off');
  const s=B.importSave(x.pre),t=B.importSave(y.pre);
  a.equal(s.roster.lena.hp,10);a.equal(s.roster.lena.injury,null);
  a.equal(t.roster.lena.hp,1);a(t.roster.lena.injury);
  a.deepEqual(B.living(s).map(u=>u.id),B.living(t).map(u=>u.id));
  for(const k of ['hour','gold','rations','arrears','seed'])a.equal(s[k],t[k]);
  a.deepEqual(s.home.stock,t.home.stock);a.equal(s.home.fuel,t.home.fuel);
 }
});
test('Warta · bezwarunkowa alternatywa i utracone okna: wystarczy inaczej obsadzić pole',()=>{
 const q=scenes[0],m=['ride','delayed','rest','paid','hire','direct'].map(mode=>from(q,mode));
 a.deepEqual(m.map(x=>[x.entry.h,x.early,x.entry.g,x.entry.r]),[
  [22,true,45,11],[23,false,45,11],[26,false,44,8],[24,false,34,8],[18,true,44,11],[18,true,50,11]]);
 a.deepEqual(m[0].entry.party.map(u=>u[1]),[10,10,10]);
 a.deepEqual(m[4].entry.party.map(u=>u[1]),[10,10,10]);a(m[4].entry.party.some(u=>u[0]==='runa'));
});
test('Warta · przy remisie najpierw imiennie wskazana osoba. Nie ma drugiego równoległego leczenia',()=>{
 const q=ride(1,['lena','miran','ira']);q.launch();
 a.deepEqual(q.view().tasks[0].workers,['miran','ira']);q.wait(7);
 a.deepEqual(q.s().home.jobs.care,{ira:7});q.wait(1);
 a.equal(q.s().roster.ira.hp,10);a.equal(q.s().roster.lena.hp,1);
 a.deepEqual(q.view().tasks[0].workers,['tola','lena']);
});
test('Warta · przejazd, zapis 4/8, zdalne Odłóż i wznowienie. Postój dokańcza zachowaną godzinę',()=>{
 const x=from(scenes[0],'ride');
 let g=F.recover(x.midfile);
 const doIt=(type,o={})=>g=F.transition(g,{type,...o});
 const wait=n=>{while(n--)doIt('waitHour')};
 a.equal(g.campaign.home.jobs.care.lena,4);a.deepEqual(preview(g.campaign).tasks[0].workers,['ira','lena']);
 doIt('priority',{job:'care',level:0});wait(1);
 a.equal(g.campaign.home.jobs.care.lena,4);
 doIt('priority',{job:'care',level:2});wait(3);
 a.equal(g.campaign.home.jobs.care.lena,7);a.equal(g.campaign.hour,22);a.equal(g.campaign.home.travel,null);
 wait(1);a.equal(g.campaign.roster.lena.hp,10);
 a.equal(g.campaign.home.jobs.log.filter(e=>e.code==='heal').length,1);
});
test('Warta · płatna lekcja blokuje prowadzenie, sama rozbudowa nie. W ruchu nauka i produkcja stoją',()=>{
 for(const paid of [false,true]){
  const q=ride(0,['lena','ira']);q.act('deck',{op:'build',kind:'yard'});
  if(paid)q.act('yardTrain',{id:'ira',skill:'relay'});
  q.launch();a.equal(q.s().home.jobs.care.lena,2);a.equal(q.s().home.travel.duration,10);
  const amount=q.s().home.stock.food;
  a.equal(q.view().onRoad.lead,paid?null:'ira');q.wait(10);
  a.equal(q.s().home.stock.food,amount);
  if(paid){
   a.equal(q.s().home.work.lesson.elapsed,0);a.equal(q.s().home.jobs.care.lena,2);
   a.equal(q.s().roster.lena.hp,1);
  }else a.equal(q.s().roster.lena.hp,10);
 }
});
test('Warta · 7 PŻ bez urazu wystarcza; nie wolno się leczyć samemu ani liczyć osoby z izby Wdów',()=>{
 let g=F.recover(JSON.stringify(require('./diag/przystan/Olin-odbior-pre.json')));
 for(const cmd of require('./diag/przystan/Olin-odbior-both-rozkazy.json')){
  if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),cmd);
  g=F.transition(g,cmd);
 }
 const post=g.campaign;a.equal(post.hour,22);a.equal(post.roster.olin.hp,7);a.equal(post.roster.olin.injury,null);
 const k=F.transition(g,{type:'swapHome',join:null,stay:'olin'}).campaign;
 a.equal(preview(k).onRoad.lead,'olin');a.equal(preview(k).onRoad.target,'lena');
 const m=B.dispatch(k,{type:'fieldJoin',id:'lena'});
 a.equal(preview(m).onRoad.lead,null);a.equal(preview(m).onRoad.target,null);
 const berth=B.dispatch(post,{type:'boatCare',id:'olin'});
 a.equal(berth.quay.boat.id,'olin');
 a.deepEqual(preview(berth).onRoad.available,[]);
 const x=B.dispatch(k,{type:'swapHome',join:null,stay:'ira'});
 a.equal(preview(x).onRoad.target,'ira');
});
test('Warta · w domu stałym bez obietnicy opieki podczas ruchu',()=>{
 const s=B.create({name:'Straż',seed:36,stewardship:true,homeMode:'fixed'});
 a.equal(preview(s).onRoad,null);
});

const {compare}=require('../platform/schedule.cjs');
const {projection}=require('../platform/forecast.cjs');
const from43=()=>B.importSave(JSON.stringify(require('./diag/warta/zmiana/h43.json')));
const pass=(s,n)=>{
 for(let i=0;i<n;i++){
   if(s.paused)s=B.dispatch(s,{type:'pause',paused:false});
   s=B.dispatch(s,{type:'tick',hours:1});
 }
 return s;
};
test('Warta · przyjazd może oddać łóżko opiekunowi po wcześniejszej zmianie chorego; oba zdarzenia wynikają ze zwykłych godzin',()=>{
 let s=from43();const start=B.exportSave(s);
 const o=compare(s,'south');
 const expect={at:55,patient:'Lena',progress:6,total:8,by:'Tola',next:'Olin'};
 a.equal(o.base.change,null);a.deepEqual(o.alt.change,expect);
 a.equal(B.exportSave(s),start);
 s=B.dispatch(s,{type:'houseCollect'});
 s=B.dispatch(s,{type:'moveHome',to:'south',pause:true});
 s=B.dispatch(s,{type:'travel',to:'south'});
 a.deepEqual(compare(s).base.change,expect);
 a.equal(preview(s).onRoad.target,'miran');
 s=pass(s,6);
 a.equal(s.hour,49);a.equal(s.roster.miran.hp,10);
 a.equal(preview(s).onRoad.target,'lena');
 a.deepEqual(projection(s,preview(s)).change,expect);
 const off=B.dispatch(s,{type:'priority',job:'care',level:0});
 a.equal(compare(off).base.change,null);
 s=pass(s,6);a.equal(s.hour,55);
 const bed=preview(s).tasks.find(t=>t.id==='care');
 a.equal(bed.target,'olin');a.equal(bed.workers[0],'tola');a.equal(s.home.jobs.care.lena,6);
 const next=pass(s,2),earlier=pass(B.dispatch(s,{type:'fieldJoin',id:'olin'}),2);
 a.equal(next.roster.lena.hp,8);a.equal(next.home.jobs.care.lena,6);
 a.equal(earlier.roster.lena.hp,10);a.equal(earlier.hour,57);
 a.equal(pass(s,10).roster.lena.hp,10);
});
test('Warta · zwykłe ukończenie w ostatniej godzinie i dokończenie po postoju nie są przerwaniem pracy',()=>{
 const p=ride(0,['lena','ira']);
 p.launch();a.equal(compare(p.s()).base.change,null);
 p.wait(3);p.act('priority',{job:'care',level:0});p.wait(2);p.act('priority',{job:'care',level:2});
 a.equal(compare(p.s()).base.change,null);
 p.wait(3);a.equal(p.s().home.jobs.care.lena,6);p.wait(2);a.equal(p.s().roster.lena.hp,10);
});
