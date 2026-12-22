'use strict';
// Node 22+. Run from unpacked 04b, with historie.json next to this file.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),f=require(root+'/battle/field.cjs'),C=require(root+'/battle/convoy.cjs'),R=require(root+'/battle/reply.cjs');
const {score}=require(root+'/tests/diag/reakcja.cjs');
const histories=JSON.parse(fs.readFileSync(__dirname+'/historie.json','utf8'));
const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
const simple=b=>{
 if(b.side==='enemy')return A.choose(b);
 const options=A.legal(b),save=options.find(c=>c.type==='rescue');
 if(save)return save;
 if(b.round===1&&b.convoy){
  const u=A.actors(b)[0],r=f.standing(b,'player').map(x=>x.id).indexOf(u.id);
  if(!b.active&&r<3){
   const c=options.find(c=>c.actor===u.id&&c.type==='move'&&c.to===['D3','C4','C5'][r]);
   if(c)return c;
  }
  return options.find(c=>c.actor===u.id&&c.type==='guard');
 }
 return options.map((c,i)=>[c,score(b,c,false,false,false,false,false,false,true,false),i]).sort((a,z)=>z[1]-a[1]||a[2]-z[2])[0][0];
};
const living=b=>b.units.filter(u=>u.side==='player');
const frame=b=>({r:b.round,step:b.step,active:b.active,progress:b.progress,
  team:living(b).map(u=>[u.id,u.name,u.at,u.hp,u.equipment.durability,u.ready,u.guarding]),
  foes:b.units.filter(u=>u.side==='enemy').map(u=>[u.id,u.name,u.at,u.hp,u.ready]),
  families:C.preview(b).map(x=>[x.no,x.at,x.choices.find(c=>!c.reason)?.at||null])});
function gate(b,tally){
 if(b.side!=='player'||b.round<4)return null;
 tally.late++;
 if(![1,2].includes(b.progress.done))return null;
 tally.partial++;
 if(living(b).some(u=>u.hp===0&&!u.saved))return null;
 tally.noDown++;
 const guard=A.legal(b).find(c=>c.type==='guard');if(!guard)return null;
 const reading=R.reply(b,guard);
 if(!reading?.attack)return null;
 tally.attack++;
 const v=A.unit(b,reading.attack.target);if(!v.hp||v.hp>5||v.equipment.durability)return null;
 tally.fragile++;
 const aids=living(b).filter(u=>u.hp>0&&u.ready&&u.id!==v.id&&f.adjacent(u.at,v.at)).map(u=>u.id);
 if(aids.length>1)return null;
 tally.ready+=1;
 return {reference:guard,line:R.line(b,guard),aids,attack:reading.attack,attackerAt:A.unit(b,reading.attack.actor).at,
  victim:[v.id,v.hp,v.equipment.durability],view:frame(b)};
}
const describe=(report)=>{
 const newlyLost=report.units.filter(u=>!u.dead).reduce((acc,u)=>acc+u.beforeArmor-u.armorLeft,0);
 return {report,potentialRepairOfNewWear:newlyLost*B.market.repairPerPoint,actualRepairSpend:0};
};
function next(g,reshuffle){
 const orders=[];const begin=c=>{orders.push(c);g=F.transition(g,c);};
 let entry=null;
 try{
  begin({type:'closeReport'});begin({type:'accept',offerId:'second-ford'});
  while(g.campaign.travel)begin(g.campaign.paused?{type:'waitHour'}:{type:'tick',hours:1});
  if(reshuffle){
   const u=B.living(g.campaign).slice().sort((x,y)=>(y.hp+y.equipment.durability)-(x.hp+x.equipment.durability)||x.startSlot-y.startSlot)[0];
   if(u&&u.startSlot!==0)begin({type:'place',id:u.id,slot:0});
  }
  begin({type:'begin'});entry={hour:g.campaign.hour,gold:g.campaign.gold,rations:g.campaign.rations,team:frame(g.battle).team};
 }catch(e){if(!e.code)throw e;return {block:e.code,orders,entry:null};}
 for(let i=0;g.battle;i++){a(i<180);begin(simple(g.battle));}
 return {orders,entry,...describe(g.campaign.completed.at(-1))};
}
function play(branch,g,remain){
 const from=g.battle.round,issued=[];
 let n=0,wait=false;
 while(g.battle){
  a(n<180);const b=g.battle;
  let c;
  if(b.side==='player'&&(branch==='now'||branch==='round'&&b.round>from)){c={type:'retreat'};wait=true;}
  else if(remain[n]){c=remain[n];if(b.side==='enemy')a.deepEqual(A.choose(b),c);}
  else c=simple(b);
  issued.push([b.round,b.step,c]);g=F.transition(g,c);n++;
 }
 const report=g.campaign.completed.at(-1);
 return {branch,issued,endedBeforeNextOwnChoice:branch==='round'&&!wait,...describe(report),
  next:next(g,false),reordered:next(g,true)};
}
function main(s){
 let g=F.open(B.create(s.opts)),start,history=[],found=null,n=0;
 const tally={late:0,partial:0,noDown:0,attack:0,fragile:0,ready:0};
 const orders=s.orders??[
  {type:'hire',id:'ira'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:6},{type:'begin'}
 ];
 for(;orders[n]||g.battle;n++){
  a(n<240);
  if(g.battle&&!found){
   const x=gate(g.battle,tally);if(x)found=x;
  }
  if(found)break;
  const c=orders[n]||simple(g.battle);
  if(g.battle?.side==='enemy'&&orders[n])a.deepEqual(A.choose(g.battle),c);
  if(c.type==='begin')start=B.exportSave(g.campaign);
  history.push(c);g=F.transition(g,c);
 }
 if(!found)return {name:s.name,seed:s.opts.seed,kind:'no-window',tally,history,start,
  completed:describe(g.campaign.completed.at(-1)),next:next(g,false),reordered:next(g,true)};
 const remaining=s.orders?s.orders.slice(n):[];
 const options=['now','round','finish'].map(k=>play(k,g,remaining));
 return {name:s.name,seed:s.opts.seed,kind:'window',tally,history,start,found,options};
}
module.exports={main,play,next,simple,gate,histories,root};
if(require.main===module){
 for(const s of [...histories,...Array.from({length:8},(_,i)=>({name:'pasmo-'+(701+i),opts:{name:'Próba odwrotu',seed:701+i}}))]){
   console.log(JSON.stringify(main(s)));
 }
}
