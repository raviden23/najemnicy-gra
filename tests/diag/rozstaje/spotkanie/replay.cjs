'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.'),D=__dirname;
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs'),R={};
const read=n=>fs.readFileSync(p.join(D,n+'.json'),'utf8').trim(),json=n=>JSON.parse(read(n));
function setup(f,k){
 let g=F.recover(read(f));const orders=[],points={},denials={};const s=()=>g.campaign;
 const go=(type,data)=>{const o=typeof type==='string'?{type,...data}:type;if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);try{g=F.transition(g,o)}catch(e){throw Object.assign(e,{mode:k,at:s().hour,order:o,place:s().place,route:s().travel,house:s().home.travel,paused:s().paused,tail:orders.slice(-4)})};orders.push(o);};
 const tick=()=>{if(s().paused&&s().undertaking&&!s().travel)go('pause',{paused:false});go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});};
 const wait=f=>{for(let n=0;f();n++){a(n<60);tick()}};
 const reach=(type,d)=>{const q=B.preview(s(),{type,...d}),r=(q.journey||q).rations;if(r>s().rations)go('buyRation',{qty:r-s().rations});go(type,d);wait(()=>s().travel);};
 const snap=n=>{const c=s(),v=B.preview(c),save=B.exportSave(c);a.deepEqual(B.importSave(save),{...c,paused:true});
 points[n]={h:c.hour,m:c.gold,r:c.rations,debt:c.arrears,place:c.place,home:c.home.place,travel:c.travel,homeTravel:c.home.travel,fuel:c.home.fuel,stock:c.home.stock.food,care:c.home.jobs.care,fields:v.people.map(u=>[u.id,u.hp,u.injury]),reserve:v.reserve.map(u=>[u.id,u.hp,u.injury]),cargo:c.cargo,offers:v.offers.map(o=>[o.id,o.earlyUntil,o.earnsEarly,o.journey.hours,o.journey.rations]),last:c.completed.at(-1)&&{id:c.completed.at(-1).offerId,done:c.completed.at(-1).progress.done,payout:c.completed.at(-1).payout,early:c.completed.at(-1).punctual},undertaking:c.undertaking};};
 const assertHome=(n,to)=>{try{B.dispatch(s(),{type:'moveHome',to,pause:true});denials[n]='legal'}catch(e){denials[n]=e.code}};
 R[k]={orders,points,denials};
 return {s,go,tick,wait,reach,snap,assertHome,b:()=>g.battle};
}
function recover(z){
 z.go('begin');
 for(let i=0;z.b();i++){
  a(i<140);const b=z.b();if(b.side==='enemy'){z.go(A.choose(b));continue;}
  const parcels=b.parcels.filter(x=>!x.delivered),gate=X.mission(b).gates.player;
  function score(o){
   const u=A.unit(b,o.actor),v=A.unit(b,o.target),own=parcels.find(x=>x.carrier===u?.id);
   if(o.type==='rescue')return 2000;if(o.type==='deliver')return 1900;if(o.type==='pickup')return 1700;
   if(o.type==='retreat')return b.progress.done?2050:-1000;
   if(o.type==='handoff'&&own&&X.dist(v.at,gate)<X.dist(u.at,gate))return 1630;
   if(o.to&&own&&X.dist(o.to,gate)<X.dist(u.at,gate))return 1500-20*X.dist(o.to,gate);
   if(o.type==='attack')return 940-v.hp;
   if(o.to&&parcels.some(x=>x.at&&!x.carrier)){
    const visible=parcels.filter(x=>x.at&&!x.carrier),from=Math.min(...visible.map(x=>X.dist(u.at,x.at))),to=Math.min(...visible.map(x=>X.dist(o.to,x.at)));
    if(to<from)return 1150-25*to;
   }
   return o.type==='guard'?500:0;
  }
  z.go(A.legal(b).map((o,i)=>[o,score(o),i]).sort((u,v)=>v[1]-u[1]||u[2]-v[2])[0][0]);
 }
}
for(const mode of ['prosto','wczesny','pozny','postoj-w-Mlynie','zaciag','zaciag-Mlyn','zaciag-pozny']){
 const z=setup('D6-h38','D6-'+mode),{s,go,wait,reach,snap}=z;
 snap('decyzja');
 if(['wczesny','pozny','zaciag','zaciag-pozny'].includes(mode))go('houseRefuel');
 if(['wczesny','zaciag'].includes(mode))go('moveHome',{to:'ford',pause:true});
 for(const o of json('D6-rozkazy'))o.type==='tick'&&s().paused?z.tick():go(o);
 snap('po-kasach');go('closeReport');a.equal(s().roster.ira.hp,3);
 if(['pozny','zaciag-pozny'].includes(mode))go('moveHome',{to:'ford',pause:true});
 if(['wczesny','pozny','zaciag','postoj-w-Mlynie','zaciag-Mlyn','zaciag-pozny'].includes(mode)){
  const to=['postoj-w-Mlynie','zaciag-Mlyn'].includes(mode)?'mill':'ford';
  reach('travel',{to});wait(()=>s().home.travel);snap('spotkanie');
  if(mode.startsWith('zaciag')){if(s().home.stock.food)go('houseCollect');go('swapHome',{stay:'ira'});go('hire',{id:'runa'});}
  else go('heal',{id:'ira'});
  snap('przed-Matryca');
 }
 reach('accept',{offerId:'sealed-recovery'});snap('wejscie');
 if(mode.startsWith('zaciag')){
  recover(z);snap('po-faktycznej-Matrycy');go('closeReport');
  if(mode!=='zaciag-Mlyn')reach('travel',{to:'ford'});
  wait(()=>s().roster.ira.hp<10);if(s().home.stock.food&&mode==='zaciag-pozny')go('houseCollect');go('fieldJoin',{id:'ira'});snap('Ira-powrot');
  if(!s().roster.runa.dead)go('swapHome',{stay:'runa'});
  reach('accept',{offerId:'second-ford'});snap('z-Ira-na-Nocna');
 }
}
const base=json('B65-rozkazy'),i=base.findIndex(o=>o.type==='accept'&&o.offerId==='sealed-recovery'),f=base.findLastIndex((o,j)=>j<i&&o.type==='travel'&&o.to==='ford')-1, south=json('B65-poludnie');
for(const mode of ['prosto','wczesny','pozny','odbior-brod','poczekaj-przed-Matryca','po-wyleczeniu']){
 const z=setup('B65-h55','B65-'+mode),{s,go,wait,reach,snap}=z;
 for(const o of base.slice(f,i))go(o);
 a.equal(s().hour,62);a.equal(s().home.crew[0],'miran');snap('decyzja');
 if(mode==='poczekaj-przed-Matryca'){
  wait(()=>s().roster.miran.hp<10);go('fieldJoin',{id:'miran'});
  reach('accept',{offerId:'sealed-recovery'});snap('wejscie');continue;
 }
 if(['wczesny','pozny','po-wyleczeniu'].includes(mode)){
  while(!B.preview(s(),{type:'moveHome',to:'home'}).canMove)go('houseRefuel');
  if(mode==='wczesny')go('moveHome',{to:'home',pause:true});
 }
 for(const o of base.slice(i)){
   if(o.type==='tick'&&s().paused)z.tick();else go(o);if(!z.b()&&s().report)break;
 }
 a.equal(s().hour,67);snap('po-Matrycy');
 for(const o of south){
   if((mode==='pozny'&&s().hour===69||mode==='po-wyleczeniu'&&s().hour===70)&&s().home.place==='ford'&&!s().home.travel)go('moveHome',{to:'home',pause:false});
   if(o.type==='tick'&&s().paused)z.tick();else go(o);if(!z.b()&&s().report)break;
 }
 a.equal(s().completed.at(-1).offerId,'southern-ford');snap('po-poludniu');go('closeReport');
 if(mode!=='prosto'){
  const to=['wczesny','pozny','po-wyleczeniu'].includes(mode)?'home':'ford';
  reach('travel',{to});wait(()=>s().home.travel);snap('spotkanie');
  wait(()=>s().roster.miran.hp<10);go('fieldJoin',{id:'miran'});snap('odebrany-Miran');
 }
 reach('accept',{offerId:'late-toll'});snap('wejscie');
}
for(const mode of ['prosto','spotkanie']){
 const z=setup('staly-h65','staly-'+mode),{go,reach,snap,assertHome}=z;
 if(z.s().report)go('closeReport');snap('decyzja');assertHome('dom-nie-pojedzie','ford');
 if(mode==='spotkanie'){
  reach('travel',{to:'home'});snap('spotkanie');
 }
 reach('accept',{offerId:'sealed-recovery'});snap('wejscie');
}
console.log(JSON.stringify(R,null,2));
