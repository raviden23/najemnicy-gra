'use strict';
const fs=require('node:fs'),path=require('node:path'),{test}=require('node:test'),assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'), Cut=require('../platform/cut.cjs'), W=require('../platform/watch.cjs'), F=require('../app/flow.cjs');
const {createArt}=require('../app/art.cjs'), {assets}=require('../tools/build.cjs');
const {jobsPanel,jobsAction}=require('../platform/jobs-panel.cjs');
const media=createArt(assets()),dir=path.join(__dirname,'fixtures','cut');
const fixtures=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(f=>B.importSave(fs.readFileSync(path.join(dir,f),'utf8')));
const plan=c=>B.preview(c,{type:'jobs'}),rooms=c=>Cut.roomData(c,plan(c)),title=c=>jobsPanel(c,{...media,ui:{},rallyUntil:null});
const tick=c=>B.dispatch(c.paused?B.dispatch(c,{type:'pause',paused:false}):c,{type:'tick',hours:1});
const act=(c,type,extra)=>B.dispatch(c,{type,...extra});
test('Pod dachem: pięć stanów po wyprawie i sto dwadzieścia zmian dyżuru bez wymyślonych ludzi',()=>{
 let checks=0;
 for(const c0 of fixtures){
   let c=c0;
   for(let h=0;h<=24;h++){
    const a=plan(c),r=Cut.roomData(c,a),ids=Object.values(r).flatMap(room=>room.people.map(p=>p.id));
    const text=Cut.section(c,a,media);
    assert.deepEqual(ids.sort(),a.people.map(p=>p.id).sort());
    assert.deepEqual([...text.matchAll(/data-scene-worker="([^"]+)"/g)].map(m=>m[1]).sort(),ids);
    assert(!/undefined|NaN|<script|<foreignObject|href=/.test(text));
    for(const room of Object.values(r)){
      if(room.active){
       assert.equal(room.left,room.people[0].left);
       assert.equal(room.ratio,room.people[0].elapsed/room.people[0].total);
      }
      for(const u of room.people)assert(room.note.includes(u.name)||u.job==='ride');
    }
    if(h<24){c=tick(c);checks++;}
   }
 }
 assert.equal(checks,120);
});
test('Światło w izbie nie oznacza, że rozpoczęto zleconą naukę; przyjęta gościni zajmuje prawdziwe miejsce',()=>{
 const [busy,pair,door,dry,wipe]=fixtures;
 const a=rooms(busy);assert.equal(a.clinic.note,'Tola → Miran');assert.equal(a.yard.active,false);assert.equal(a.yard.note,'Lena czeka: Tola leczy');
 assert.equal(rooms(pair).still.note,'Lena + Maryna');
 assert.equal(rooms(pair).clinic.note,'Tola → Nera');
 assert.equal(rooms(pair).still.left,1);
 assert.equal(tick(pair).home.stock.food,pair.home.stock.food+3);
 assert(!plan(door).people.some(o=>o.id==='maryna'));assert.equal(B.preview(door,{type:'maryna'}).canJoin,true);
 assert.equal(rooms(dry).still.active,false);assert.match(rooms(dry).still.note,/2/);
 assert.equal(B.living(wipe).length,0);assert(!B.preview(wipe,{type:'houseWork'}).meeting);
 assert.equal(plan(wipe).people.length,4);
});
test('Przed zmianą: każdy dostępny podgląd ma skutek prawdziwego kliknięcia i nie przesuwa czasu',()=>{
 let count=0, paused=0;
 for(const c0 of fixtures){
  let c=c0.report?act(c0,'closeReport'):c0;
  for(let h=0;h<10;h++){
    const before=JSON.stringify(c),a=plan(c);
    const buttons=[...title(c).matchAll(/<button\b[^>]+data-cp-id="([^"]+)"[^>]+data-cu-shift="([^"]+)"/g)];
    for(const [,id,announcement] of buttons){
      const forecast=W.describe(c,a,id);
      assert.equal(announcement,media.h(forecast.text));assert.doesNotMatch(announcement,/undefined|null|NaN|\{[nh]\}/);
      assert.equal(JSON.stringify(c),before);
      let actual;
      jobsAction(c,{send:cmd=>{actual=F.transition(F.open(c),cmd).campaign;},confirm:(_,yes)=>yes(),ui:{}},id);
      assert(actual);assert.equal(c.hour,actual.hour);assert.deepEqual(plan(actual),forecast.after);
      assert.equal(JSON.stringify(c),before);
      if(c.paused)paused++;
      count++;
    }
    c=tick(c);
  }
 }
 assert(count>350&&paused>5);
});
test('Przejazd zatrzymuje wszystkie stanowiska; nikt nie wypada z wozu po wczytaniu',()=>{
 let c=act(fixtures[1],'moveHome',{to:'ford',pause:true});
 const here=plan(c).people.map(v=>v.id);
 const hours=c.home.travel.duration;
 for(let i=0;i<hours;i++){
    const q=rooms(c);assert.deepEqual(Object.keys(q),['wagon']);
    assert.deepEqual(here,q.wagon.people.map(v=>v.id));
    assert.equal(q.wagon.left,hours-i);assert.equal(q.wagon.people[0].job,'ride');
    const re=B.importSave(B.exportSave(c));
    assert.equal(rooms(re).wagon.left,hours-i);
    c=tick(c);
 }
 assert(c.paused);assert(!rooms(c).wagon);
});

