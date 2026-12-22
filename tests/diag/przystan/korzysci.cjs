'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.'),D=__dirname;
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs');
const read=n=>fs.readFileSync(p.join(D,n+'.json'),'utf8').trim(),open=n=>F.recover(read(n));
const results={};
function game(g,name){
 const trace=[],points={},denials={};
 const s=()=>g.campaign,c=(type,data={})=>({type,...data});
 const go=(type,data)=>{const o=typeof type==='string'?c(type,data):type;if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);g=F.transition(g,o);trace.push(o);};
 const reject=(label,code,type,data)=>{a.throws(()=>B.dispatch(s(),c(type,data)),{code},label);denials[label]=code;};
 const tick=()=>{if(s().paused&&s().undertaking)go('pause',{paused:false});go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});};
 const wait=test=>{for(let n=0;test();n++){a(n<65);tick();}};
 const snap=(n)=>{const x=s(),r=B.preview(x),q=B.preview(x,c('quay')); const persist=x.pending?null:B.exportSave(x);
  if(persist){a.deepEqual(B.importSave(persist),{...x,paused:true});if(process.env.NJ_PROOF)fs.writeFileSync(p.join(process.env.NJ_PROOF,name+'-'+n+'.json'),persist+'\n');}
  points[n]={h:x.hour,m:x.gold,r:x.rations,debt:x.arrears,wages:B.preview(x,c('wages')).wages,meals:r.mealSize,place:x.place,home:x.home.place,homeTravel:x.home.travel,fuel:x.home.fuel,stock:x.home.stock.food,care:x.home.jobs.care,lesson:x.home.work.lesson,crew:r.reserve.map(u=>[u.id,u.hp,u.injury]),field:r.people.map(u=>[u.id,u.hp,u.injury,u.equipment.durability]),pending:x.pending,journey:x.travel,undertaking:x.undertaking,quay:q,paused:x.paused,jobs:B.preview(x,c('jobs')).summary,
   offers:r.offers.map(o=>[o.id,o.journey.hours,o.journey.rations,o.earlyUntil,o.earnsEarly]),last:x.completed.at(-1)};
 };
 const reach=(type,id)=>{const data=type==='travel'?{to:id}:{offerId:id},q=B.preview(s(),c(type,data)),r=q.journey||q;
  if(r.rations>s().rations)go('buyRation',{qty:r.rations-s().rations});go(type,data);wait(()=>s().travel);};
 results[name]={trace,points,denials};
 return {s,go,reject,tick,wait,snap,reach,b:()=>g.battle};
}
function start(name,tag='Olin'){
 const pre=tag==='Olin'?'Olin-pusto':tag==='D3'?'D3-pusto':'D3-wczesny';
 const ta=tag==='Olin'?'Olin-pusto-physical':'D3-pusto-both';
 const z=game(open(pre+'-pre'),name);
 for(const o of JSON.parse(read(ta+'-rozkazy'))){
   z.go(o);
   if(!z.b()&&z.s().report)break;
 }
 a(B.preview(z.s(),{type:'quay'}).bed);
 if(tag==='Olin')a(B.preview(z.s(),{type:'quay'}).ferry);
 z.snap('rozliczenie-listy');z.go('closeReport');z.snap('decyzja');
 return z;
}
function toll(z){
 a.equal(z.s().place,'north');
 z.go('begin');z.snap('wejscie-na-rogatki');
 const tar=['D2','D6'];
 for(let n=0;z.b();n++){
  a(n<165);const b=z.b();
  if(b.side==='enemy'){z.go(A.choose(b));continue;}
  const list=A.legal(b),own=X.standing(b,'player');
  const score=o=>{
   const u=A.unit(b,o.actor),v=A.unit(b,o.target);
   if(o.type==='rescue')return 1800;
   if(o.type==='retreat')return b.progress.done&&own.some(v=>v.hp<=3)&&b.round>=3?1700:-1000;
   if(o.to&&tar.includes(o.to))return 1450+(o.to==='D2'?2:1);
   if(o.type==='guard'&&tar.includes(u.at))return 1390;
   if(o.type==='attack')return tar.includes(v.at)?1350:700;
   if(o.to){
    const free=tar.filter(at=>!own.some(x=>x.at===at));
    if(free.length){
     const d=Math.min(...free.map(h=>X.dist(o.to,h))),before=Math.min(...free.map(h=>X.dist(u.at,h)));
     if(d<before)return 810-30*d;
    }
   }
   return o.type==='guard'?440:0;
  };
  z.go(list.map((o,i)=>[o,score(o),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0]);
 }
 z.snap('po-rogatkach');z.go('closeReport');
 if(B.living(z.s()).length<3){
   z.reject('bez-minimum','NEED_RECRUIT','accept',{offerId:'road-toll'});
   z.snap('nie-ma-trzech');
   z.reach('travel','mill');z.go('fieldJoin',{id:'olin'});z.snap('odzyskany-olin');
 }
 z.reach('accept','road-toll');z.snap('nastepna-praca');
 z.go('begin');z.snap('wejscie-nastepna');
}
function branch(n){
 const z=start(n);
 if(n==='lozko'){
  z.go('boatCare',{id:'olin'});
  z.go('swapHome',{stay:'lena'});
  z.reject('przed-wyzdrowieniem','NO_BERTH','boatJoin',{id:'olin'});
  z.wait(()=>z.s().hour<30);
  z.snap('dwie-kuracje');z.go('boatJoin',{id:'olin'});z.go('fieldJoin',{id:'lena'});
  z.reject('bez-drugiej-lodzi','NO_BERTH','boatTrip');
 }else if(n==='prom'){
  z.go('swapHome',{stay:'lena'});z.go('heal',{id:'olin'});
  z.wait(()=>z.s().hour<30);z.go('fieldJoin',{id:'lena'});
  z.snap('dwie-kuracje');z.go('boatTrip');z.tick();z.snap('w-polowie-promu');
  const moved=F.recover(B.exportSave(z.s()));
  let recovered=moved;
  while(recovered.campaign.travel)recovered=F.transition(recovered,{type:'waitHour'});
  z.wait(()=>z.s().travel);a.equal(B.exportSave(z.s()),B.exportSave(recovered.campaign));
  z.reject('prom-jednorazowy','NO_BERTH','boatTrip');
  z.snap('po-promie');
 }else{
  z.go('swapHome',{stay:'olin'});
 }
 z.snap('przed-przyjeciem');z.reach('accept','late-toll');z.snap('dojscie');toll(z);
}
function famine(){
 const z=start('pelne-osiem');
 z.go('boatCare',{id:'olin'});
 for(const id of ['runa','wika','sil','dobek','nera'])z.go('hire',{id});
 a.equal(B.living(z.s()).length,8);
 z.snap('dziewiec-placi');
 z.wait(()=>z.s().hour<24);z.snap('apel');
 z.wait(()=>z.s().hour<30);z.snap('gotowy-bez-miejsca');
 z.reject('pelne-pole','FULL_ROSTER','boatJoin',{id:'olin'});
 z.reject('brak-drugiej-lodzi','NO_BERTH','boatTrip');
 z.reject('przekladanie-pancerza','IN_BOAT','swap',{kind:'armor',id:'olin',other:'runa'});
 z.reject('odlozenie-do-osady','IN_BOAT','swapHome',{stay:'olin'});
 z.reject('magiczne-leczenie','IN_BOAT','heal',{id:'olin'});
 z.go('swapHome',{stay:'runa'});z.go('boatJoin',{id:'olin'});z.snap('odbior');
 z.go('pause',{paused:false});z.go('tick',{hours:24});z.snap('alarm');
 a.equal(z.s().hour,36);a(z.s().paused);
}
function cabin(){
 const z=start('pelna-osada-i-uczen');
 z.go('boatCare',{id:'olin'});z.go('joinMaryna');
 z.go('swapHome',{stay:'lena'});z.go('swapHome',{stay:'ira'});z.snap('trzy-miejsca-plus-lozko');
 z.go('deck',{op:'build',kind:'yard'});
 z.go('yardTrain',{id:'lena',skill:'relay'});z.snap('oplacone');
 z.reject('placenie-z-lodzi','DECK_BUSY','yardTrain',{id:'olin',skill:'relay'});
 z.reject('lekcja-przed-powrotem','IN_BOAT','train',{id:'olin',skill:'relay'});
 z.reject('uczen-nie-jest-wolny','DECK_BUSY','fieldJoin',{id:'lena'});
 z.reject('lozko-nie-miejscem-na-pokladzie','HOUSE_CREW','swapHome',{stay:'miran'});
 z.go('houseRefuel');z.go('houseRefuel');z.go('moveHome',{to:'ford',pause:true});
 z.wait(()=>z.s().hour<30);z.snap('dom-w-drodze-lozko-gotowe');
 z.go('boatJoin',{id:'olin'});z.snap('odbior-bez-domu');
 a(z.s().home.travel);a.equal(z.s().home.crew.length,2);a(z.s().home.work.lesson);
}
function remote(){
 const z=start('obce-nabrzeze','D3-early');
 z.reject('miala-tylko-liste','NO_BERTH','boatTrip');
 z.go('boatCare',{id:'nera'});
 z.reject('zbyt-malo-do-zlecenia','NEED_RECRUIT','accept',{offerId:'late-toll'});
 z.reach('travel','north');z.snap('oddalona-zdrowa');
 z.reject('odbior-zdalny','NO_BERTH','boatJoin',{id:'nera'});
 z.reach('travel','mill');z.snap('przed-odbiorem');
 z.go('boatJoin',{id:'nera'});z.snap('po-odbiorze');
}
for(const k of ['lozko','prom','trojka'])branch(k);
famine();cabin();remote();
const c=results.lozko.points['wejscie-na-rogatki'].pending;
const f=results.prom.points['wejscie-na-rogatki'].pending;
a.deepEqual(c,f);
const l=results.lozko.points['po-rogatkach'].last,prom=results.prom.points['po-rogatkach'].last;
a.deepEqual(l.units,prom.units);a.equal(l.payout,prom.payout);a.equal(prom.punctual-l.punctual,4);
function reliefForecast(){
 const z=start('prognoza-pomocy','D3-early');
 z.go('boatCare',{id:'nera'});
 // A reversible diagnostic calendar with the existing wages and hunger.
 // No edits: spend down by ordinary passage of time, then inspect the available
 // routes 5 hours after an unpaid meal, while the patient can already be picked up.
 for(let i=0;z.s().gold||z.s().rations;i++){
   a(i<100);
   z.go('pause',{paused:false});z.go('tick',{hours:24});
 }
 while(z.s().hour%12!==5)z.tick();
 z.snap('odbior-wystarcza');
 const c=z.s();a.equal(c.hour,269);a.equal(B.preview(c).recovery,false);
 const weak=game(F.open(c),'brak-zywnosci');
 weak.wait(()=>weak.s().hour<273);weak.snap('gotowa-ale-zywnosci-brak');a.equal(B.preview(weak.s()).recovery,true);
 const far=game(F.open(c),'za-daleko');far.reach('travel','ford');far.snap('pomoc-z-dala');a.equal(B.preview(far.s()).recovery,true);
 z.go('boatJoin',{id:'nera'});z.snap('po-odbiorze');a.equal(B.preview(z.s()).recovery,false);
}
reliefForecast();
a.equal(B.preview(open('Olin-pusto-physical-raport').campaign,{type:'quay'}),null);
console.log(JSON.stringify(results,null,2));
