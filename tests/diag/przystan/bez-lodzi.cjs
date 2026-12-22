'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),D=__dirname,root=p.resolve(process.argv[2]||'.');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs');
const read=n=>fs.readFileSync(p.join(D,n+'.json'),'utf8').trim();
const result={};
function run(mode){
 let g=F.recover(read('Olin-pusto-pre'));const orders=[],points={};
 const s=()=>g.campaign,b=()=>g.battle;
 const go=(type,fields)=>{const o=typeof type==='string'?{type,...fields}:type;if(b()?.side==='enemy')a.deepEqual(A.choose(b()),o);g=F.transition(g,o);orders.push(o);};
 const wait=f=>{for(let i=0;f();i++){a(i<80);go(s().paused?'waitHour':'tick',s().paused?{}:{hours:1});}};
 const snap=n=>{
  const c=s(),q=B.preview(c,{type:'quay'}),r=B.preview(c);
  if(process.env.NJ_PROOF&&!c.pending)fs.writeFileSync(p.join(process.env.NJ_PROOF,mode+'-'+n+'.json'),B.exportSave(c)+'\n');
  points[n]={h:c.hour,m:c.gold,r:c.rations,debt:c.arrears,place:c.place,home:c.home.place,fuel:c.home.fuel,stock:c.home.stock.food,usage:c.quay.boat,quay:q,field:r.people.map(u=>[u.id,u.hp,u.injury,u.equipment.armorId,u.equipment.durability,u.startSlot]),meals:r.mealSize,wages:B.preview(c,{type:'wages'}).wages,offers:r.offers.map(o=>[o.id,o.earlyUntil,o.earnsEarly,o.journey.hours,o.journey.rations]),pending:c.pending,last:c.completed.at(-1)};
  a.equal(c.quay.boat,null);
 };
 for(const o of JSON.parse(read('Olin-pusto-physical-rozkazy'))){go(o);if(!b()&&s().report)break;}
 go('closeReport');snap('h22');
 a.equal(s().hour,22);a(B.preview(s(),{type:'quay'}).ferry);
 go('place',{id:'miran',slot:1});go('place',{id:'ira',slot:3});
 go('swap',{id:'miran',other:'olin',kind:'armor'});
 if(mode==='naprawa'){
  go('repair',{id:'miran'});go('repair',{id:'ira'});
 }
 snap('przed-droga');
 go('accept',{offerId:'late-toll'});wait(()=>s().travel);
 snap('przybycie');go('begin');snap('wejscie');
 const tar=['D2','D6'];
 for(let n=0;b();n++){
  a(n<165);if(b().side==='enemy'){go(A.choose(b()));continue;}
  const x=b(),list=A.legal(x),own=X.standing(x,'player');
  const score=o=>{
   const u=A.unit(x,o.actor),v=A.unit(x,o.target);
   if(o.type==='rescue')return 1800;
   if(o.type==='retreat')return x.progress.done&&own.some(v=>v.hp<=3)&&x.round>=3?1700:-1000;
   if(o.to&&tar.includes(o.to))return 1450+(o.to==='D2'?2:1);
   if(o.type==='guard'&&tar.includes(u.at))return 1390;
   if(o.type==='attack')return tar.includes(v.at)?1350:700;
   if(o.to){
    const free=tar.filter(at=>!own.some(v=>v.at===at));
    if(free.length){
     const d=Math.min(...free.map(h=>X.dist(o.to,h))),before=Math.min(...free.map(h=>X.dist(u.at,h)));
     if(d<before)return 810-30*d;
    }
   }
   return o.type==='guard'?440:0;
  };
  go(list.map((o,i)=>[o,score(o),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0]);
 }
 snap('rozliczenie');go('closeReport');snap('mapa');
 const revisitStart=g;
 let unavailable=null;
 if(B.living(s()).length>=3){
  go('accept',{offerId:'road-toll'});snap('nastepna-praca');go('begin');snap('wejscie-nastepna');
 }else{try{B.dispatch(s(),{type:'accept',offerId:'road-toll'});}catch(e){unavailable=e.code;}a.equal(unavailable,'NEED_RECRUIT');}
 const revisit={};
 if(mode==='naprawa'){
   let x=F.transition(revisitStart,{type:'travel',to:'mill'});
   const route=[{type:'travel',to:'mill'}];
   while(x.campaign.travel){const o={type:'tick',hours:1};route.push(o);x=F.transition(x,o);}
   const c=x.campaign,q=B.preview(c,{type:'quay'});
   a.equal(c.quay.boat,null);a(q.usable&&q.bed&&q.ferry);
   if(process.env.NJ_PROOF)fs.writeFileSync(p.join(process.env.NJ_PROOF,'naprawa-zachowana-lodz-po-powrocie.json'),B.exportSave(c)+String.fromCharCode(10));
   Object.assign(revisit,{route,h:c.hour,gold:c.gold,rations:c.rations,stock:c.home.stock.food,quay:q});
 }
 result[mode]={orders,points,unavailable,revisit};
}
for(const mode of ['bezplatny','naprawa'])run(mode);
console.log(JSON.stringify(result,null,2));
