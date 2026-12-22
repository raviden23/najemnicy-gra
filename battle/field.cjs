'use strict';
const data=require('./data/field.json');
const gear=require('./data/gear.json');
const {armorAt}=require('./gear.cjs');
const rules=require('./data/rules.json');
const condition=require('./condition.cjs');
const opposition=require('./data/opposition.json');
const {abs}=Math;
const cells=Array.from({length:data.rows*data.columns},(_,i)=>String.fromCharCode(65+i%data.columns)+(1+Math.floor(i/data.columns)));
const coords=Object.fromEntries(cells.map((cell,i)=>[cell,[i%data.columns,Math.floor(i/data.columns)]]));
// Odd rows are shifted half a hex right. Convert to axial for range and adjacency.
function dist(a,b){
  const [col,row]=coords[a], [x,y]=coords[b];
  const q=col-(row>>1)-x+(y>>1), r=row-y;
  return (abs(q)+abs(r)+abs(q+r))/2;
}
const edges=Object.fromEntries(cells.map(c=>[c,cells.filter(t=>dist(c,t)===1)]));
const alive=u=>u.hp>0&&!u.saved;
const standing=(b,side)=>b.units.filter(u=>alive(u)&&(!side||u.side===side));
const opposed=(b,u)=>standing(b).filter(x=>x.side!==u.side);
const adjacent=(a,b)=>a&&b&&dist(a,b)===1;
const tied=(b,u)=>opposed(b,u).some(x=>adjacent(x.at,u.at));
// Variants replace layout, cargo and caption only. They do not carry an
// alternate rule path or a saved copy of the campaign.
const variant=b=>Object.hasOwn(data.variants,b.offerId)&&data.variants[b.offerId].missionId===b.missionId?data.variants[b.offerId]:null;
const terrain=b=>{
  const base=data.terrains[b.terrainId],v=variant(b);
  return v?.vein?{...base,vein:v.vein}:base;
};
const mission=b=>{
  const base=data.missions[b.missionId],v=variant(b);
  if(b.convoy&&b.missionId==='ford')return {...base,limit:8};
  return v?{...base,...v}:base;
};
const beast=u=>u.side==='enemy'&&u.look.beast;
const armor=(u,durability=u.equipment.durability)=>beast(u)?opposition.swarm.hide:armorAt(u.equipment.armorId,durability);
const weapon=u=>beast(u)?opposition.swarm.natural:gear.weapons[u.equipment.weaponId];
const objectives=b=>mission(b).targets||[mission(b).objective].filter(Boolean);
const total=b=>mission(b).required||mission(b).targets?.length||mission(b).parcels?.length||mission(b).checkpoints?.length;
const reach=(u,from,to)=>{
  const d=dist(from,to),w=weapon(u);
  return d>=w.min&&d<=w.range;
};
const carried=(b,u)=>b.parcels.find(p=>p.carrier===u.id);
const mass=(b,u)=>armor(u).mass+(carried(b,u)?.mass||0);
const readyPaths=(b,u)=>b.traces.map(tr=>{
  const weight=mass(b,u);
  const blocker=standing(b).find(x=>x.at===tr.start);
  const near=u.at===tr.end||adjacent(u.at,tr.end);
  const reason=!near?'far':blocker?'blocked':weight>tr.capacity?'heavy':b.active===u.id?'moved':!u.ready?'spent':null;
  return {...tr,weight,near,reason,blocker:blocker?.name||null};
});
function routes(b,u) {
  const land=terrain(b);
  const closed=new Set([...land.blocked,...standing(b).map(x=>x.at)]);
  const zone=new Set(opposed(b,u).flatMap(x=>edges[x.at]));
  const onContact=zone.has(u.at);
  const budget=onContact?1:condition.movement(u,armor(u).stride);
  const paths={[u.at]:{cost:0,path:[],vein:land.vein.includes(u.at)}};
  const q=[u.at];
  for(let i=0;i<q.length;i++){
    const at=q[i];
    if(at!==u.at&&zone.has(at))continue;
    for(const to of edges[at]){
      if(closed.has(to))continue;
      const soft=land.soft?.includes(to)&&mass(b,u)>=rules.heavy;
      const extra=(land.mud.includes(to)?rules.mudExtra:0)+(soft?rules.softExtra:0);
      const cost=paths[at].cost+1+(onContact?0:extra);
      const vein=paths[at].vein&&land.vein.includes(to);
      if(cost>budget||paths[to]?.cost<cost||(paths[to]?.cost===cost&&(!vein||paths[to].vein)))continue;
      paths[to]={cost,path:[...paths[at].path,to],breakAway:onContact,contact:zone.has(to),vein};
      q.push(to);
    }
  }
  delete paths[u.at];
  return paths;
}
module.exports={data,beast,objectives,total,cells,coords,edges,dist,alive,standing,opposed,adjacent,tied,terrain,mission,armor,weapon,reach,routes,readyPaths,mass,carried};
