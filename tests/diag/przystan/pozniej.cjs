'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]);
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs');
const save=fs.readFileSync(p.join(__dirname,'h45.json'),'utf8').trim(), R={};
for(const mode of ['zwykla','naprawa','trojka','platna','lozko','lozko-naprawa','prom','pozostawiony','kleska-tola','kleska-izba']){
 let g=F.recover(save);const orders=[],states={},errors={}; const s=()=>g.campaign;
 const keeps=mode==='trojka'||mode==='kleska-tola', outside=mode==='pozostawiony'||mode==='kleska-izba';
 const go=(type,d)=>{const o=typeof type==='string'?{type,...d}:type;g=F.transition(g,o);orders.push(o)};
 const deny=(n,type,d)=>{try{B.dispatch(s(),{type,...d});errors[n]='legal'}catch(e){errors[n]=e.code}};
 const snap=n=>{const c=s(),r=B.preview(c),q=B.preview(c,{type:'quay'}),data=B.exportSave(c);a.deepEqual(B.importSave(data),{...c,paused:true});states[n]={h:c.hour,m:c.gold,r:c.rations,debt:c.arrears,place:c.place,home:c.home.place,reserve:r.reserve.map(u=>[u.id,u.hp]),field:r.people.map(u=>[u.id,u.hp,u.injury,u.equipment.durability]),stock:c.home.stock.food,meal:r.mealSize,help:r.offers.filter(o=>o.missionId==='relief'||o.id.startsWith('relief')).map(o=>o.id),boat:c.quay.boat,q, offers:r.offers.map(o=>[o.id,o.earlyUntil,o.earnsEarly]),last:c.completed.at(-1)};if(process.env.WRITE)fs.writeFileSync(p.join(__dirname,mode+'-'+n+'.json'),data+'\n');};
 const tick=()=>go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});
 const wait=f=>{for(let i=0;f();i++){a(i<40);tick()}};
 const reach=(type,d)=>{const q=B.preview(s(),{type,...d}),req=(q.journey||q).rations;if(req>s().rations)go('buyRation',{qty:req-s().rations});go(type,d);wait(()=>s().travel)};
 const close=()=>go('closeReport');
 snap('start');
 go('houseCollect',{item:'food'});
 if(mode.startsWith('lozko')||outside){go('boatCare',{id:'olin'});if(!outside)go('swapHome',{stay:'lena'});}
 if(keeps)go('swapHome',{stay:'olin'});
 if(mode==='naprawa'){go('repair',{id:'miran'});go('repair',{id:'ira'});}
 if(mode==='platna'){go('swapHome',{stay:'lena'});go('heal',{id:'olin'});go('repair',{id:'miran'});go('repair',{id:'ira'});wait(()=>s().hour<53);go('fieldJoin',{id:'lena'});if(mode==='lozko-naprawa'){go('repair',{id:'miran'});go('repair',{id:'ira'});}}
 if(mode.startsWith('lozko')){wait(()=>s().hour<49);snap('w-polowie');g=F.recover(B.exportSave(s()));wait(()=>s().hour<53);go('boatJoin',{id:'olin'});go('fieldJoin',{id:'lena'});if(mode==='lozko-naprawa'){go('repair',{id:'miran'});go('repair',{id:'ira'});}}
 if(mode==='prom'){go('boatTrip');wait(()=>s().travel);}
 snap('odjazd');reach('accept',{offerId:'road-toll'});snap('przybycie');go('begin');
 const tar=['D2','D6'];
 for(let n=0;g.battle;n++){
  a(n<165);const b=g.battle;if(b.side==='enemy'){go(A.choose(b));continue;}
  const own=X.standing(b,'player');
  if(mode.startsWith('kleska')){go(A.legal(b).find(o=>o.type==='guard')||A.legal(b).find(o=>o.type==='retreat'));continue;}
  const score=o=>{
   const u=A.unit(b,o.actor),v=A.unit(b,o.target);
   if(o.type==='rescue')return 1800;
   if(o.type==='retreat')return b.progress.done&&own.some(v=>v.hp<=3)&&b.round>=3?1700:-1000;
   if(o.to&&tar.includes(o.to))return 1450+(o.to==='D2'?2:1);
   if(o.type==='guard'&&tar.includes(u.at))return 1390;
   if(o.type==='attack')return tar.includes(v.at)?1350:700;
   if(o.to){const free=tar.filter(at=>!own.some(v=>v.at===at));if(free.length){const d=Math.min(...free.map(h=>X.dist(o.to,h))),before=Math.min(...free.map(h=>X.dist(u.at,h)));if(d<before)return 810-30*d;}}
   return o.type==='guard'?440:0;
  };
  go(A.legal(b).map((o,i)=>[o,score(o),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0]);
 }
 snap('raport');close();snap('po');
 deny('nowa-praca','accept',{offerId:'sealed-recovery'});deny('lokalny-werbunek','hire',{id:'runa'});
 if(outside||keeps){
  deny('odbior-na-trakcie','boatJoin',{id:'olin'});
  reach('travel',{to:'mill'});snap('po-powrocie');
  go(keeps?'fieldJoin':'boatJoin',{id:'olin'});snap('odzyskany');
 }
 if(B.living(s()).length>=3){reach('accept',{offerId:'sealed-recovery'});snap('nast-wejscie');}
 R[mode]={orders,states,errors};
}
console.log(JSON.stringify(R,null,2));
