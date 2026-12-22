'use strict';
// Coordinates start at the top-left corner; there is no campaign state here.
const frame=require('./data/frame.json');
const eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const key=([x,y])=>x+','+y;
const byKind=(a,b)=>a.kind<b.kind?-1:a.kind>b.kind?1:0;
const has=k=>typeof k==='string'&&Object.hasOwn(frame.types,k);
function check(ok,code='DECK_LAYOUT'){if(!ok)throw Object.assign(new Error(code),{code});}
// New companies buy capability and weight, not coordinates. Schema 2 stays playable
// when an older save is imported; never rotate the owner's old settlements on import.
function initial(mode){if(mode==='crew')return {schema:3,modules:[{kind:'still'}],charter:false};return {schema:2,modules:[],charter:true};}
function footprint({kind,x,y,rot}){
 check(has(kind)&&Number.isInteger(x)&&Number.isInteger(y)&&(rot===0||rot===1));
 return Array.from({length:frame.types[kind].len},(_,i)=>[x+(!rot?i:0),y+(rot?i:0)]);
}
function stations(deck){
 check(deck&&deck.schema===3&&deck.charter===false&&Array.isArray(deck.modules));
 const kinds=deck.modules.map(m=>{check(m&&Object.keys(m).length===1&&typeof m.kind==='string');return m.kind;});
 check(kinds[0]==='still'&&(kinds.length===1||kinds.length===2&&kinds[1]==='yard'));
 const mass=kinds.reduce((n,k)=>n+frame.types[k].mass,frame.emptyMass);
 return {active:kinds.slice(),mass,nominal:mass,surcharge:0,imbalance:0,
     by:Object.fromEntries(kinds.map(k=>[k,{power:true}]))};
}
function evaluate(deck){
 if(deck?.schema===3)return stations(deck);
 check(deck&&deck.schema===2&&Array.isArray(deck.modules)&&deck.modules.length<=Object.keys(frame.types).length);
 check(typeof deck.charter==='boolean'&&(!deck.charter||!deck.modules.length));
 const used=new Set(), active=[], occupied={}, by={}, loads=[0,0];let nominal=frame.emptyMass;
 for(const m of deck.modules){
  check(m&&has(m.kind)&&!used.has(m.kind),'DECK_DUPLICATE');
  used.add(m.kind);
  const cells=footprint(m), power=cells.some(c=>frame.steam.some(p=>eq(c,p)));
  if(power)active.push(m.kind);
  by[m.kind]={cells,power};
  nominal+=frame.types[m.kind].mass;
  for(const c of cells){
   const [x,y]=c;
   check(x>=0&&y>=0&&x<frame.cols&&y<frame.rows,'DECK_EDGE');
   check(!eq(c,frame.heart),'DECK_HEART');
   check(!Object.hasOwn(occupied,key(c)),'DECK_OVERLAP');
   occupied[key(c)]=m.kind;
   if(x!==frame.heart[0])loads[+(x>frame.heart[0])]++;
  }
 }
 const imbalance=Math.abs(loads[0]-loads[1]);
 const surcharge=imbalance>=frame.imbalanceLimit?frame.imbalanceCost:0;
 return {mass:nominal+surcharge,nominal,surcharge,active:active.sort(),imbalance,loads,occupied,by};
}
function valid(deck){try{evaluate(deck);return true;}catch{return false;}}
function propose(deck,cmd){
 evaluate(deck);
 check(cmd&&cmd.type==='deck'&&has(cmd.kind));
 if(deck.schema===3){
   check(cmd.kind==='yard'&&['build','remove'].includes(cmd.op));
   const on=deck.modules.length===2;
   check((cmd.op==='build')!==on,on?'DECK_DUPLICATE':'DECK_MISSING');
   const updated=initial('crew');
   if(!on)updated.modules.push({kind:'yard'});
   return {deck:updated,cost:{...frame.fees[cmd.op]},effect:evaluate(updated)};
 }
 const {op,kind,x,y,rot}=cmd;
 check(['build','shift','remove'].includes(op));
 const old=deck.modules.find(m=>m.kind===kind);
 check((op==='build')?!old:!!old,old?'DECK_DUPLICATE':'DECK_MISSING');
 if(op==='shift')check(old.x!==x||old.y!==y||old.rot!==rot,'DECK_UNCHANGED');
 const modules=deck.modules.filter(m=>m.kind!==kind).map(m=>({...m}));
 if(op!=='remove')modules.push({kind,x,y,rot});
 const updated={schema:2,modules:modules.sort(byKind),charter:false};
 const effect=evaluate(updated);
 return {deck:updated,cost:{...frame.fees[deck.charter?'charter':op]},effect};
}
module.exports={initial,valid,footprint,evaluate,propose,frame};

