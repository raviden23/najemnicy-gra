'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),D=__dirname,root=p.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs');
const read=n=>fs.readFileSync(p.join(D,n+'.json'),'utf8').trim(),base=JSON.parse(read('D6-rozkazy'));
const results={};
function branch(mode,kind){
 let g=F.recover(read(mode==='brak-posilku'?'h38-przed-zakupem-jedzenia':'h38'));const orders=[],points={},s=()=>g.campaign;
 const go=(type,d)=>{const o=typeof type==='string'?{type,...d}:type;if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);g=F.transition(g,o);orders.push(o);};
 const tick=()=>{if(s().paused&&s().undertaking&&!s().travel)go('pause',{paused:false});go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});};
 const wait=f=>{for(let i=0;f();i++){a(i<55);tick();}};
 const travel=to=>{go('travel',{to});wait(()=>s().travel);};
 const snap=n=>{const x=s(),v=B.preview(x),save=B.exportSave(x);a.deepEqual(B.importSave(save),{...x,paused:true});
  const trip=to=>B.preview(x,{type:'travel',to});points[n]={h:x.hour,m:x.gold,r:x.rations,debt:x.arrears,field:v.people.map(u=>[u.id,u.hp,u.injury]),house:x.home.place,place:x.place,squadRoad:x.travel,houseRoad:x.home.travel,fuel:x.home.fuel,stock:x.home.stock.food,ward:x.h2.sites.ford,undertaking:x.undertaking,quotes:Object.fromEntries(['ford','north','mill','south'].map(to=>[to,trip(to)])),homeQuote:B.preview(x,{type:'moveHome',to:'ford'}),offers:v.offers.map(o=>[o.id,o.earlyUntil,o.earnsEarly,o.journey.hours,o.journey.rations])};};
 const no=(label,type,d)=>{try{const r=B.dispatch(s(),{type,...d});points[label]={allowed:true,place:r.place,home:r.home.place};}catch(e){points[label]={allowed:false,code:e.code};}};
 if(mode==='brak-posilku'){go('fieldJoin',{id:'lena'});go('boatJoin',{id:'ira'});go('repairSquad',{cost:20});go('place',{id:'olin',slot:4});}
 if(mode==='bez-paliwa'||mode==='brak-posilku')no('bez-wyslania','moveHome',{to:'ford',pause:true});
 else {go('houseRefuel');if(mode==='pozny'&&kind==='przystanek')snap('h38-po-paliwie');}
 if(mode==='wczesny')go('moveHome',{to:'ford',pause:true});
 if(mode==='inny-cel'){go('houseRefuel');go('houseRefuel');go('moveHome',{to:'north',pause:true});}
 if(mode==='przed-pierwsza'){
  go('moveHome',{to:'ford',pause:true});
  if(kind==='prosto'){
   go('accept',{offerId:'late-toll'});wait(()=>s().hour<42);snap('h42-pierwsza-bez-postoju');wait(()=>s().travel);
  }else{
   travel('ford');snap('h42-pierwsza-postoju');wait(()=>s().home.travel);snap('h46-pierwsza-spotkanie');
   no('najwczesniej-odbior','houseCollect');go('accept',{offerId:'late-toll'});wait(()=>s().travel);
  }
  snap('pierwsza-umowa-'+kind);return {orders,points};
 }
 for(const o of base)o.type==='tick'&&s().paused?tick():go(o);
 a.equal(s().hour,51);go('closeReport');snap(mode+'-'+kind+'-h51');
 if(mode==='pozny')go('moveHome',{to:'ford',pause:true});
 if(mode==='inny-cel')no('brak-zmiany-kursu','moveHome',{to:'ford',pause:true});
 if(kind==='prosto'){
  const target='sealed-recovery';if(mode==='brak-posilku'){no('bez-posilku-prosto','accept',{offerId:target});return {orders,points};}go('accept',{offerId:target});
  wait(()=>s().hour<hypothetical());
  snap(mode+'-prosto-przechodzi-h58');
  wait(()=>s().travel);snap(mode+'-prosto-u-celu');
 }else{
  travel('ford');snap(mode+'-przystanek-po-przybyciu');
  if(s().home.travel&&s().home.travel.to==='ford'){wait(()=>s().home.travel);snap(mode+'-przystanek-spotkanie');}
  if(s().home.place==='ford'&&!s().home.travel){
   if(!s().home.stock.food){no('brak-posilku-w-magazynie','houseCollect');}
   else {go('houseCollect');snap(mode+'-przystanek-racje-odebrane');}
  }else no('brak-odbioru','houseCollect');
  if(mode==='brak-posilku'){no('bez-posilku-z-brodu','accept',{offerId:'sealed-recovery'});return {orders,points};}
  go('accept',{offerId:'sealed-recovery'});wait(()=>s().travel);snap(mode+'-przystanek-u-celu');
 }
 function hypothetical(){return 58}
 return {orders,points};
}
for(const mode of ['wczesny','pozny','bez-paliwa','inny-cel','brak-posilku','przed-pierwsza'])for(const kind of ['prosto','przystanek'])results[[mode,kind].join('/')] = branch(mode,kind);
console.log(JSON.stringify(results,null,2));
