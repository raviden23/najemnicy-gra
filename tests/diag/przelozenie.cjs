'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),R=require(root+'/battle/reply.cjs'),D=require(root+'/tests/diag/dyzur.cjs'),field=require(root+'/battle/field.cjs');
const rear={...D.standard,order:D.standard.order.map(([id,n])=>[id,id==='miran'?5:id==='nera'?3:n])};
function setup(w,layout){
 const e=D.first(w,w==='class'?rear:D.standard); const first=D.info(e.state());
 e.go('closeReport');
 // Same two cashiers as C's rotated reference. Pass the unused good mail to the threatened cashier.
 for(const [id,slot] of [['nera',1],['miran',3],['lena',4],['dobek',5]])e.go('place',{id,slot});
 e.go('swap',{kind:'armor',id:'nera',other:'dobek'});
 if(layout==='mail')e.go('swap',{kind:'armor',id:'lena',other:'miran'});
 if(layout==='class')e.go('place',{id:'lena',slot:3}); // Miran is sent to A3.
 e.go('accept',{offerId:'late-toll'});while(e.state().travel)e.tick();e.go('begin');e.auto();
 return {e,first};
}
function units(b){return b.units.map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.ready]);}
const list=(e)=>A.legal(e.battle());
function doIt(e,c,trace){
 a(c); const b=e.battle();
 trace.push({r:b.round,step:b.step,c,before:units(b),forecast:['guard','move','disengage','return'].includes(c.type)?R.line(b,c):null});
 e.go(c);e.auto();
}
const pick=(e,type,actor,arg)=>list(e).find(c=>c.type===type&&(!actor||c.actor===actor)&&(!arg||[c.to,c.target,c.trace].includes(arg)));
function complete(e,mode,trace){
 for(const [id,p] of [['nera','D2'],[mode==='class'?'lena':'miran','D6']]){
  if(!e.battle())break;
  const m=pick(e,'move',id,p);if(m){doIt(e,m,trace);if(e.battle()){const g=pick(e,'guard',id);if(g)doIt(e,g,trace);}}
 }
 while(e.battle()&&e.battle().round<3){
  let g=pick(e,'guard');
  const b=e.battle(),m=A.unit(b,'miran');
  const risk=R.reply(b,g);
  if(mode==='react'&&b.round===2&&m.hp<=4&&!m.equipment.durability&&risk?.attack?.target==='miran'){
    // Every ordinary way out still exposes Miran, even those outside current reach.
    // First rule: if no safe way out and an ally's guard exposes the unarmoured
    // cashier, let the cashier guard before that incoming blow.
    const options=list(e).filter(c=>c.actor==='miran'&&c.type==='disengage')
      .map(c=>[c,R.reply(b,c)]).filter(([c,r])=>r?.attack?.target!=='miran')
      .sort(([x],[y])=>field.dist(x.to,'A5')-field.dist(y.to,'A5'));
    g=options[0]?.[0]||pick(e,'guard','miran')||g;
  }
  doIt(e,g,trace);
 }
 if(e.battle())doIt(e,pick(e,'retreat'),trace);
}
function continueHome(e){
 const s=()=>({hour:e.state().hour,gold:e.state().gold,rations:e.state().rations,debt:e.state().arrears,place:e.state().place,home:e.state().home.place,crew:B.living(e.state()).map(u=>[u.id,u.hp,u.equipment.durability])});
 const before=s();
 const err=fn=>{try{fn();return null;}catch(e){if(!e.code)throw e;return e.code;}};
 e.go('closeReport');
 const preview=B.preview(e.state()).offers.map(o=>[o.id,o.journey.rations]);
 const direct=err(()=>e.go('accept',{offerId:'road-toll'}));
 let home=null,block=null,bought=0;
 if(direct){
  block=err(()=>e.go('travel',{to:'home'}));
  if(block==='INSUFFICIENT_RATIONS'){
   const quote=B.preview(e.state(),{type:'travel',to:'home'});
   bought=quote.rations-e.state().rations;e.go('buyRation',{qty:bought});e.go('travel',{to:'home'});
  }else if(block)throw Error(block);
  while(e.state().travel)e.tick();home=s();
  let next=err(()=>e.go('accept',{offerId:'road-toll'}));
  if(next==='NEED_RECRUIT')return {before,preview,direct,initialReturnBlock:block,home,bought,next:null,blocked:next};
  if(next==='INSUFFICIENT_RATIONS'){
   const offer=B.preview(e.state()).offers.find(x=>x.id==='road-toll');
   const want=offer.journey.rations-e.state().rations;e.go('buyRation',{qty:want});bought+=want;e.go('accept',{offerId:'road-toll'});
  }else if(next)throw Error(next);
 }
 while(e.state().travel)e.tick();e.go('begin');
 return {before,preview,direct,initialReturnBlock:block,home,bought,next:s(),battleSeed:e.battle().seed};
}
function returnOnly(state){
 let g=F.open(state);const orders=[];const balances=()=>({hour:g.campaign.hour,gold:g.campaign.gold,rations:g.campaign.rations,debt:g.campaign.arrears,place:g.campaign.place});
 const go=c=>{orders.push(c);g=F.transition(g,c);};
 go({type:'closeReport'});const quote=B.preview(g.campaign,{type:'travel',to:'home'});
 let bought=0,reason=null;
 try{go({type:'travel',to:'home'});}
 catch(e){
  reason=e.code;if(reason!=='INSUFFICIENT_RATIONS')return {reason,quote,orders,arrival:null};
  bought=quote.rations-g.campaign.rations;
  go({type:'buyRation',qty:bought});go({type:'travel',to:'home'});
 }
 while(g.campaign.travel){if(g.campaign.paused)go({type:'pause',paused:false});go({type:'tick',hours:1});}
 a.equal(g.campaign.place,g.campaign.home.place);
 return {reason,bought,quote,arrival:balances(),orders};
}
function run(w,layout){
 const {e,first}=setup(w,layout), trace=[],entry=units(e.battle());
 complete(e,layout,trace);
 const second=D.info(e.state());
 const returned=returnOnly(e.state()),next=continueHome(e);
 return {w,layout,entry,first,second,returned,next,trace,orders:e.orders};
}
if(require.main===module)for(const [w,l] of [['normal','same'],['normal','mail'],['normal','react'],['shift','mail'],['shift','react'],['class','class']])console.log(JSON.stringify(run(w,l)));
module.exports={setup,units,pick,doIt,complete,continueHome,run};
