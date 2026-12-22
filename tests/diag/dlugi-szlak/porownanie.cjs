'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),root=p.resolve(process.argv[2]||'.'),d=__dirname;
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),X=require(root+'/battle/field.cjs'),C=require(root+'/battle/convoy.cjs'),R=require(root+'/battle/reply.cjs');
const read=n=>fs.readFileSync(p.join(d,n+'.json'),'utf8').trim(),start=read('po-late-toll'),logs=Object.fromEntries(['A','B'].map(n=>[n,JSON.parse(read(n+'-rozkazy'))]));
const entries={},firsts={};
function play(seg,bind,firstRule=null,singleShot=false,stopAfter=1){
 let g=F.recover(start);const orders=[],frames=[],phases={};let count=0;
 const s=()=>g.campaign;
 const go=o=>{
  if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);
  if(g.battle&&o.actor&&!o.actor.startsWith('foe:'))frames.push({o,round:g.battle.round,at:g.battle.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability]),family:g.battle.convoy?C.preview(g.battle).map(x=>[x.no,x.at,x.choices.find(c=>!c.reason)?.at]):[]});
  g=F.transition(g,o);orders.push(o);
 };
 const snap=(name)=>{
  const c=s(),str=B.exportSave(c);
  phases[name]={h:c.hour,m:c.gold,r:c.rations,debt:c.arrears,place:c.place,fuel:c.home.fuel,home:c.home.place,homeStock:c.home.stock.food,crew:c.home.crew,people:B.living(c).map(u=>[u.id,u.hp,u.injury,u.equipment.durability,u.skills]),cargo:c.cargo,ward:c.h2,offers:B.preview(c).offers.map(o=>o.id),report:c.completed.at(-1)};
 };
 const tape=logs[bind],ix=tape.findIndex(o=>o.type==='begin');
 for(const o of tape.slice(0,ix+1))go(o);
 entries[seg]=s().pending;
 firsts[bind]=tape[ix+1];
 if(firstRule){
  const startTape=logs[firstRule], selector=startTape[startTape.findIndex(o=>o.type==='begin')+1];
  a(A.legal(g.battle).some(o=>JSON.stringify(o)===JSON.stringify(selector)));
  go(selector);
  let used=false;
  while(g.battle){
   a(++count<200);
   let q=g.battle.side==='enemy'?A.choose(g.battle):pol(bind,g.battle);
   if(singleShot&&!used&&q.type==='move'&&q.actor==='dobek'&&g.battle.round===1){
    const b=g.battle,shot=A.legal(b).find(o=>o.type==='attack'&&o.actor==='dobek'&&o.target==='foe:0');
    if(shot){
     used=true;q=shot;
     phases.visible={round:b.round,units:b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability]),shoot:A.preview(b,shot),reply:R.reply(b,shot)};
    }
   }
   go(q);
  }
  if(singleShot)a(used);
 }else{
  let j=ix+1;
  while(g.battle){a(++count<200);go(tape[j++]);}
 }
 snap('brod');
 if(seg==='A-oryginal')a.equal(require('../../version10.cjs').save10(B.exportSave(s())),read('A-oryginal-h95'));
 if(stopAfter===2){
  const tick=()=>go(s().paused?{type:'waitHour'}:{type:'tick',hours:1});
  const wait=test=>{for(let i=0;test();i++){a(i<70);tick();}};
  const reach=(type,id)=>{const q=type==='accept'?{type,offerId:id}:{type,to:id};const v=B.preview(s(),q),w=v.journey||v;if(w.rations>s().rations)go({type:'buyRation',qty:w.rations-s().rations});go(q);wait(()=>s().travel);};
  go({type:'closeReport'});
  reach('travel','ford');go({type:'houseCollect'});
  const repairs=B.preview(s(),{type:'repairSquad'});
  if(repairs.repairs.length>=2)go({type:'repairSquad',cost:repairs.cost});else for(const u of repairs.repairs)go({type:'repair',id:u.id});
  const person=B.living(s()).filter(u=>u.injury).sort((a,b)=>a.hp-b.hp||a.id.localeCompare(b.id))[0];
  if(person){go({type:'swapHome',stay:person.id});wait(()=>s().roster[person.id].hp<10);go({type:'fieldJoin',id:person.id});}
  go({type:'wardPledge',place:'mill',offerId:'salt-return'});
  reach('accept','salt-return');snap('przed-beczkami');go({type:'begin'});
  while(g.battle){a(++count<350);go(g.battle.side==='enemy'?A.choose(g.battle):player(g.battle,A.legal(g.battle)));}
  snap('beczki');go({type:'closeReport'});reach('travel','ford');
  if(s().home.stock.food)go({type:'houseCollect'});
  const care=B.living(s()).filter(u=>u.injury).sort((a,b)=>a.hp-b.hp||a.id.localeCompare(b.id))[0];
  if(care){go({type:'swapHome',stay:care.id});wait(()=>s().roster[care.id].hp<10);go({type:'fieldJoin',id:care.id});}
  wait(()=>s().hour<128);snap('koniec');
 }
 return {orders,phases,frames};
}
function pol(name,b){
 const L=A.legal(b);if(name==='B')return player(b,L);
 const foes=X.standing(b,'enemy'),target=['D3','D5'];
 const score=c=>{
  if(c.type==='retreat')return b.progress.done&&b.units.some(x=>x.side==='player'&&x.at&&x.hp<=4)?1800:-1000;
  const u=A.unit(b,c.actor);
  if(c.type==='rescue')return 2000;
  if(c.type==='attack')return 980-A.unit(b,c.target).hp;
  if(c.type==='guard')return target.includes(u.at)?810:330;
  if(c.to){const dist=foes.length?Math.min(...foes.map(v=>X.dist(v.at,c.to))):10;return target.includes(c.to)?840:540-dist*20;}
  return 0;
 };
 return L.map((o,i)=>[o,score(o),i]).sort((a,z)=>z[1]-a[1]||a[2]-z[2])[0][0];
}
function player(b,list){
 const m=X.mission(b),own=X.standing(b,'player'),foes=X.standing(b,'enemy');
 const conv=b.convoy?.families.filter(f=>!f.done), parcels=b.parcels||[], short=parcels.find(x=>x.id==='flask'||x.id==='skin')||parcels[1]||parcels[0];
 function rate(o){
  const u=A.unit(b,o.actor),v=A.unit(b,o.target);
  if(o.type==='retreat'){
   if(b.progress.done&&(!conv||own.some(x=>x.hp<=4)))return 1100;
   if(b.round>=4&&own.length<=1)return 1070;
   return -600;
  }
  if(o.type==='rescue')return 1200;
  if(o.type==='deliver')return 1010;
  if(o.type==='pickup')return o.parcel===short?.id?940:850;
  if(o.type==='handoff')return X.dist(v.at,m.gates.player)<X.dist(u.at,m.gates.player)?875:30;
  if(o.type==='attack'){
   if(conv){
    const close=(conv.length?conv.map(f=>f.at):['B4']).some(f=>X.dist(v.at,f)<=2);
    return (close?790:570)+(u.id==='miran'?18:0)+(v.hp<=4?70:0);
   }
   return v.hp<=4?655:490;
  }
  if(o.to){
   if(conv){
    const f=conv[0]?.at||'B4',way=C.preview(b).find(k=>k.at===f),wanted=way?.choices.find(k=>k.reason==='escort')?.at||way?.choices.find(k=>!k.reason)?.at||'C4';
    const near=X.dist(o.to,wanted),from=X.dist(u.at,wanted);
    if(near<=1&&from>1)return 815-near*3+(u.equipment.durability?12:0);
    const tie=foes.filter(x=>X.adjacent(x.at,o.to)&&X.dist(x.at,f)<=2&&!X.tied(b,x)).length;
    if(tie)return 790+10*tie;
    if(o.type==='disengage'&&u.hp<=4&&!foes.some(e=>X.adjacent(o.to,e.at)))return 805;
    return Math.max(125,330-near*20)+(o.to==='D3'||o.to==='D5'?20:0);
   }
   const carry=parcels.find(k=>k.carrier===u.id);
   if(carry)return 820-X.dist(o.to,m.gates.player)*23;
   const item=short&&!short.delivered&&!short.carrier?short:parcels.find(x=>x.at&&!x.delivered);
   return item?.at?630-X.dist(o.to,item.at)*38+(o.to===item.at?130:0):0;
  }
  return o.type==='guard'?455:0;
 }
 return list.map((o,i)=>({o,n:rate(o),i})).sort((a,b)=>b.n-a.n||a.i-b.i)[0]?.o;
}
const v={
 'A-oryginal':play('A-oryginal','A',null,false,2),
 'B-oryginal':play('B-oryginal','B'),
 'A-z-otwarciem-B':play('A-z-otwarciem-B','A','B'),
 'B-jeden-strzal':play('B-jeden-strzal','B','B',true),
 'B-z-otwarciem-A':play('B-z-otwarciem-A','B','A'),
};
a.deepEqual(entries['A-oryginal'],entries['B-oryginal']);
console.log(JSON.stringify({entry:entries['A-oryginal'],firsts,v},null,2));
