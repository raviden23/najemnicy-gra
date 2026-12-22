'use strict';
const assert=require('node:assert/strict'),B=require('../core.cjs'),A=require('../../battle/core.cjs');
const G=require('../../battle/proof.cjs'),R=require('./b3.cjs'),P=require('./b6.cjs');
const run=P.run, wait=P.wait, still=P.still, forge=P.forge;
const create=(active=true,homeMode='fixed')=>B.create({settlement:'legacy',name:'Ugoda w Łasze',seed:246013,homeMode,stewardship:active});
const hire=id=>({type:'hire',id}), offer=offerId=>({type:'accept',offerId}), close={type:'closeReport'};
const tick=hours=>({type:'tick',hours}), policy=policy=>({type:'housePolicy',policy});
const pledge=(place,offerId='first-ford')=>({type:'wardPledge',place,offerId});
const tally=(s)=>({hour:s.hour,gold:s.gold,rations:s.rations,debt:s.arrears,fuel:s.home.fuel,place:s.place,
  stock:s.home.stock,iron:s.cargo.salvage,h2:s.h2,crew:B.living(s).map(u=>u.id)});
function preparation(active=true,homeMode='fixed'){
 return run(create(active,homeMode),still,hire('ira'),hire('olin'));
}
function ford(s,brief=false){
 let n=run(s,offer('first-ford'));n=wait(n,n.travel.duration);n=run(n,{type:'begin'});
 return R.shortFord(n,'ira',brief?2:20);
}
function at(s,to){
 let n=run(s,...(s.report?[close]:[]),...(s.place===to?[]:[{type:'travel',to}]));
 return n.travel?wait(n,n.travel.duration):n;
}
function mixed(kind){
 const h2=kind!=='control', mobile=kind.startsWith('river'), place=mobile?'ford':'home';
 let s=preparation(h2,mobile?'mobile':'fixed');
 if(mobile)s=run(s,{type:'moveHome',to:place,pause:true});
 if(kind.endsWith('serve'))s=run(s,pledge(place));
 const f=ford(s);assert.equal(f.result.progress.done,3);
 s=at(f.state,place);
 if(s.home.travel)s=wait(s,s.home.travel.duration-s.home.travel.elapsed);
 if(kind.endsWith('cash'))s=run(s,{type:'wardPay'});
 s=run(s,forge);
 const initial=mobile?20:16;
 s=wait(s,Math.max(0,initial-s.hour));
 const upfront=tally(s);
 s=run(s,policy('food'));
 s=wait(s,(mobile?28:32)-s.hour);
 if(s.home.stock.food)s=run(s,{type:'houseCollect'});
 s=run(s,policy('fuel'));
 s=wait(s,44-s.hour);
 const end=tally(s),q=B.preview(s,{type:'forgeArmor',id:'olin'});
 const armorAllowed=q.reason===null;
 const trade=x=>run(x,{type:'forgeArmor',id:'olin',armorId:q.armorId,allowance:q.allowance});
 const emergency=kind==='river-none'?(()=>{
   const before=B.preview(s,{type:'moveHome',to:'mill'});
   let x=run(s,{type:'houseRefuel'});
   assert.equal(x.home.fuel,7);assert(!B.preview(x,{type:'moveHome',to:'mill'}).canMove);
   x=run(x,{type:'houseRefuel'});
   assert.equal(x.gold,s.gold-10);
   assert.equal(x.home.fuel,12);assert(B.preview(x,{type:'moveHome',to:'mill'}).canMove);
   x=trade(x);
   assert.throws(()=>run(x,hire('dobek')),{code:'INSUFFICIENT_FUNDS'});
   const withoutBuckle=tally(run(x,{type:'sell',itemId:'buckle'},hire('dobek')));
   return {need:before.fuel,spent:10,withoutBuckle};
 })():null;
 if(armorAllowed)s=trade(s);
 let join=false, afterSale=null;
 try{s=run(s,hire('dobek'));join=true;}catch(e){
  assert.equal(e.code,'INSUFFICIENT_FUNDS');
  if(s.cargo.buckle&&s.gold+10>=11)afterSale=tally(run(s,{type:'sell',itemId:'buckle'},hire('dobek')));
 }
 const restored=B.importSave(B.exportSave(s));
 assert.deepEqual(restored.h2,s.h2);
 const continuation=B.preview(restored,{type:'moveHome',to:'mill'});
 if(continuation?.canMove){
   const moving=run(restored,{type:'moveHome',to:'mill',pause:true});
   assert.equal(moving.home.travel.to,'mill');
 }
 return {upfront,end,after:tally(s),armorAllowed,join,afterSale,emergency,continuation,wardReport:f.state.completed.at(-1).wardGiven??null};
}
function shortage(){
 let s=preparation(false);
 s=wait(s,36);
 assert.equal(s.rations,0);s=run(s,tick(24));
 assert.equal(s.hour,48);assert.equal(s.paused,true);assert.equal(s.arrears,14);
 return tally(s);
}
function reserveRecovery(){
 let s=run(create(true,'mobile'),hire('ira'),hire('olin'),{type:'swapHome',stay:'olin'},
   {type:'place',id:'lena',slot:1},{type:'place',id:'miran',slot:2},
   ...['ira','miran','lena'].map(id=>({type:'trade',id,kind:'armor',gearId:'coat'})));
 let n=run(s,offer('southern-ford'));n=wait(n,n.travel.duration);n=run(n,{type:'begin'});
 const t=R.makeFight(n);
 for(const [type,actor,target] of R.collapseMoves){t.act(o=>o.type===type&&o.actor===actor&&(!target||o.to===target||o.target===target));t.ai();}
 s=t.finish().state;
 assert.equal(B.living(s).length,0);assert.equal(s.home.crew[0],'olin');
 s=B.importSave(B.exportSave(s));
 // Earned emergency food and coin must not be consumed by the debt.
 const out=R.shortRelief(R.go(run(s,close),'relief-1'),true);
 assert.equal(out.state.rations,12);
 assert(out.state.gold>=26);
 const rejoined=run(out.state,close,...['jada','mora','toren'].map(hire));
 assert.equal(B.living(rejoined).length,3);
 return {wipe:tally(s),aid:tally(out.state),rejoined:tally(rejoined)};
}
function sample(){
 const kinds=['control','stay-none','stay-serve','stay-cash','river-none','river-serve','river-cash'];
 return {mixed:Object.fromEntries(kinds.map(k=>[k,mixed(k)])),debt:shortage(),reserve:reserveRecovery()};
}
if(require.main===module)console.log(JSON.stringify(sample(),null,2));
module.exports={sample,mixed,preparation,create,ford,at,pledge,shortage,reserveRecovery,tally};
