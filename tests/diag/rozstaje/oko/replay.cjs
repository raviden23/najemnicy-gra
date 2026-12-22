'use strict';
// Cztery zwykłe zatrudnienia. Przed pierwszym z nich na 0.8 nie można kupić pustej próby.
// Wejście: legalna kampania z wydania 0.7; porównanie do faktycznego rozpoczęcia walki.
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),D=__dirname,r=p.resolve(process.argv[2]||'.');
const B=require(r+'/campaign/core.cjs'),F=require(r+'/app/flow.cjs'),A=require(r+'/battle/core.cjs'),X=require(r+'/battle/field.cjs'),R={};
const raw=n=>fs.readFileSync(p.join(D,n+'.json'),'utf8').trim();
function game(file,key){
 let g=F.recover(raw(file));const orders=[],points={},denials={},s=()=>g.campaign;
 const go=(type,d)=>{const o=typeof type==='string'?{type,...d}:type;if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);g=F.transition(g,o);orders.push(o)};
 const tick=()=>{if(s().paused&&s().undertaking&&!s().travel)go('pause',{paused:false});go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});};
 const until=f=>{for(let i=0;f();i++){a(i<80,[key,s().hour]);tick();}};
 const reach=(type,d)=>{const q=B.preview(s(),{type,...d}),r=(q.journey||q).rations;if(r>s().rations)go('buyRation',{qty:r-s().rations});go(type,d);until(()=>s().travel);};
 const snap=n=>{const c=s(),v=B.preview(c),jobs=B.preview(c,{type:'jobs'});points[n]={h:c.hour,m:c.gold,r:c.rations,debt:c.arrears,place:c.place,home:c.home.place,homeRide:c.home.travel,fuel:c.home.fuel,food:c.home.stock.food,care:c.home.jobs.care,crew:v.reserve.map(u=>[u.id,u.hp,u.injury]),field:v.people.map(u=>[u.id,u.hp,u.injury]),paused:c.paused,undertaking:c.undertaking,offers:v.offers.map(x=>[x.id,x.earlyUntil,x.earnsEarly]),jobs:jobs.tasks,log:jobs.log,goal:c.home.work.reserveFuelTo,last:c.completed.at(-1)};const save=B.exportSave(c);a.deepEqual(B.importSave(save),{...c,paused:true});};
 const no=(label,type,d)=>{try{B.dispatch(s(),{type,...d});denials[label]='legal'}catch(e){denials[label]=e.code||e.message}};
 R[key]={orders,points,denials};return {s,go,tick,until,reach,snap,no,b:()=>g.battle};
}
function play(z,kind){
 z.go('begin');
 for(let i=0;z.b();i++){
  a(i<180);const b=z.b();if(b.side==='enemy'){z.go(A.choose(b));continue;}
  const own=X.standing(b,'player'),par=b.parcels?.filter(v=>!v.delivered)||[],gate=X.mission(b).gates?.player;
  const score=o=>{
   const u=A.unit(b,o.actor),t=A.unit(b,o.target),carry=par.find(x=>x.carrier===u?.id);
   if(o.type==='rescue')return 2800;
   if(o.type==='retreat')return b.progress.done&&own.some(v=>v.hp<=3)&&b.round>=3?2050:-1100;
   if(kind==='toll'){
    const sites=['D2','D6'];
    if(o.to&&sites.includes(o.to))return 1450+(o.to==='D2'?2:1)+(o.actor==='dobek'?5:0);
    if(o.type==='guard'&&sites.includes(u.at))return 1390;
    if(o.type==='attack')return sites.includes(t.at)?1350:700;
    if(o.to){const free=sites.filter(at=>!own.some(v=>v.at===at));if(free.length){const d=Math.min(...free.map(x=>X.dist(o.to,x))),f=Math.min(...free.map(x=>X.dist(u.at,x)));if(d<f)return 810-30*d;}}
   }else{
    if(o.type==='deliver')return 1900;
    if(o.type==='relay')return 1750;
    if(o.type==='pickup')return 1700;
    if(o.type==='handoff'&&carry&&X.dist(t.at,gate)<X.dist(u.at,gate))return 1630;
    if(o.to&&carry&&X.dist(o.to,gate)<X.dist(u.at,gate))return 1500-20*X.dist(o.to,gate);
    if(o.type==='attack')return 940-t.hp;
    if(o.to&&par.some(x=>x.at&&!x.carrier)){const v=par.filter(x=>x.at&&!x.carrier),f=Math.min(...v.map(x=>X.dist(u.at,x.at))),d=Math.min(...v.map(x=>X.dist(o.to,x.at)));return d<f?1150-d*25:0;}
   }
   return o.type==='guard'?480:0;
  };
  z.go(A.legal(b).map((o,i)=>[o,score(o),i]).sort((u,v)=>v[1]-u[1]||u[2]-v[2])[0][0]);
 }
}
const get=(z,k,n)=>{
 z.snap(n);const s=z.s(),v=B.preview(s),stats=B.preview(s,{type:'jobs'});
 Object.assign(R[k].points[n],{trial:s.trials,cargo:s.cargo,rates:stats.tasks,fieldDetails:v.people.map(x=>[x.id,x.hp,x.equipment,x.skills]),scout:Object.fromEntries(v.offers.map(q=>[q.id,{from:s.place,where:q.location,observer:q.intelligence?.observer||null,house:q.intelligence?.house||false,seen:q.intelligence?.formation||[],bonus:q.earnsEarly,until:q.earlyUntil,journey:q.journey}])),plan:B.preview(s,{type:'moveHome',to:'south'})});
};
const plans=[['wika-blind','wika'],['runa','runa'],['swap-olin','runa'],['move-home','runa']];
for(const [k,id] of plans){
 const z=game('start',k),{go,s,reach,until}=z;
 get(z,k,'przed-podpisem');if(id==='wika')a.throws(()=>B.dispatch(s(),{type:'trial',id}),{code:'NO_INFORMATION'});
 until(()=>s().hour<47);
 go('houseCollect');for(const x of ['lena','olin','ira'])go('fieldJoin',{id:x});
 go('swapHome',{stay:'olin'});go('hire',{id});go('swap',{kind:'armor',id:'olin',other:id});go('swap',{kind:'weapon',id:'olin',other:id});
 go('repair',{id});go('repair',{id:'ira'});go('place',{id,slot:0});go('place',{id:'ira',slot:1});go('place',{id:'lena',slot:2});go('place',{id:'miran',slot:3});
 reach('accept',{offerId:'road-toll'});play(z,'toll');get(z,k,'Kasy');go('closeReport');
 reach('accept',{offerId:'sealed-recovery'});play(z,'recover');get(z,k,'Matryca');go('closeReport');
 reach('travel',{to:'ford'});go('swapHome',{stay:id});until(()=>s().roster[id].hp<10);
 go('fieldJoin',{id});go('houseCollect');go('swapHome',{stay:'miran'});
 if(k==='swap-olin'){go('swapHome',{stay:id,join:'olin'});go('swap',{kind:'weapon',id,other:'olin'});go('swap',{kind:'armor',id,other:'olin'});go('place',{id:'olin',slot:0});}
 get(z,k,'przed-rozdzieleniem');
 if(k==='move-home'){go('moveHome',{to:'south',pause:true});get(z,k,'wyslany');}
 reach('travel',{to:'south'});get(z,k,'po-dojsciu');
 if(k==='move-home'){until(()=>s().home.travel);get(z,k,'po-spotkaniu');}
 reach('accept',{offerId:'southern-ford'});get(z,k,'legalne-wejscie');
 const trial=F.transition(F.open(s()),{type:'begin'});a.ok(trial.battle);
 R[k].entryProof={fork:[{type:'begin'}],enemies:trial.battle.units.filter(u=>u.side==='enemy').map(u=>[u.name,u.at,u.equipment.weaponId,u.equipment.armorId])};
 if(k!=='move-home'){
  go('leaveOffer');reach('travel',{to:'ford'});until(()=>s().roster.miran.hp<10);get(z,k,'powrot');
  if(s().home.stock.food)go('houseCollect');go('fieldJoin',{id:'miran'});get(z,k,'odebrane');
 }
}
const pre=k=>R[k].points['przed-rozdzieleniem'].scout['southern-ford'];
const at=k=>R[k].points['po-dojsciu'].scout['southern-ford'];
a.equal(pre('runa').observer,'olin');a.equal(at('runa').observer,null);
a.deepEqual(pre('runa').seen,at('wika-blind').seen);
a.deepEqual(at('wika-blind').seen,at('swap-olin').seen);
a.deepEqual(R.runa.entryProof.enemies,R['wika-blind'].entryProof.enemies);
a.deepEqual(pre('runa').seen.map(u=>[u.name,u.at,u.weaponId,u.armorId]),R.runa.entryProof.enemies);
console.log(JSON.stringify(R));
