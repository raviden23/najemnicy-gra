'use strict';

// Variant only. No AP, attacker, armour or damage changes are made here.
const config=Object.freeze({name:'Kładka',cost:2,manaCost:3,preparationTurns:1,range:4,cooldownTurns:2});
const directions=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const key=(q,r)=>q+','+r;
const gone=u=>u.hp<=0||u.retreated||u.escaped;
const expiry=12; // local candidate; absolute ticks, displayed to both sides.
const markText='Otworzy kładkę dla obu stron. Wejście kosztuje zwykły ruch';
function makeBridge(sites){
 const allowed=new Set(sites);
 function movementPassable({cell,tick}){
  return Boolean(cell&&(!cell.obstacle||allowed.has(cell.id)&&cell.bridge?.expiresAt>tick));
 }
 function distanceOnMap(ctx,start,goals,extra){
  const cells=new Map(ctx.cells.map(p=>[p.id,p]));
  if(!cells.has(start))return Infinity;
  const nodes=[[start,0]],seen=new Set([start]);
  for(let i=0;i<nodes.length;i++){
   const [at,cost]=nodes[i];if(goals.has(at))return cost;
   const p=cells.get(at);
   for(const [dq,dr] of directions){
    const next=cells.get(key(p.q+dq,p.r+dr));
    if(!next||seen.has(next.id)||!(next.id===extra||movementPassable({cell:next,tick:ctx.tick})))continue;
    const occupant=ctx.units.find(x=>x.at===next.id&&!gone(x));
    if(occupant&&!goals.has(next.id))continue;
    seen.add(next.id);nodes.push([next.id,cost+1]);
   }
  }
  return Infinity;
 }
 function cellOptions(ctx){
  const from=ctx.cells.find(p=>p.id===ctx.u.at);
  return ctx.cells.filter(p=>allowed.has(p.id)&&p.obstacle&&!movementPassable({cell:p,tick:ctx.tick})&&ctx.dist(from,p)<=config.range&&!ctx.units.some(w=>!gone(w)&&w.at===p.id));
 }
 function beneficiaries(ctx,to){
  const foemen=new Set(ctx.units.filter(w=>!gone(w)&&w.side!==ctx.u.side).map(w=>w.at));
  return ctx.units.filter(w=>!gone(w)&&w.id!==ctx.u.id&&w.side===ctx.u.side)
   .filter(w=>{
    const base=distanceOnMap(ctx,w.at,foemen);
    const open=distanceOnMap(ctx,w.at,foemen,to);
    return Number.isFinite(open)&&open<base;
   }).map(w=>w.id);
 }
 function describe(ctx){
  return {...config,blockedBy:null,aftereffect:markText,beneficiaries:beneficiaries(ctx,ctx.to)};
 }
 function onSpell(ctx){
  const cell=cellOptions(ctx).find(c=>c.id===ctx.to);if(!cell)return false;
  cell.bridge={expiresAt:ctx.tick+expiry};
  ctx.log('bridgeOpen',{actor:ctx.u.id,to:cell.id,expiresAt:cell.bridge.expiresAt});return true;
 }
 function onTurn(ctx){
  for(const cell of ctx.cells)if(cell.bridge?.expiresAt<=ctx.tick){delete cell.bridge;ctx.log('bridgeEnd',{to:cell.id});}
 }
 function onMove(ctx){
  const cell=ctx.cells.find(p=>p.id===ctx.to);
  if(cell?.bridge?.expiresAt>ctx.tick)ctx.log('bridgeCross',{actor:ctx.u.id,to:cell.id});
 }
 return {cellOptions,describe,onSpell,onTurn,onMove,movementPassable,distanceOnMap};
}
function createCombo(scenario){
 const bridge=makeBridge(scenario.bridgeSites??[]);
 const marks=new Map();
 const cellsWithMarks=ctx=>({...ctx,cells:ctx.cells.map(c=>({...c,bridge:marks.get(c.id)}))});
 return {
  spells:{bridge:{...config,cellTarget:true}},
  cellOptions:ctx=>bridge.cellOptions(cellsWithMarks(ctx)).map(p=>({spell:'bridge',to:p.id})),
  describe:ctx=>ctx.id==='bridge'?bridge.describe(cellsWithMarks(ctx)):{},
  onSpell(ctx){
   if(ctx.id!=='bridge')return false;
   const x=cellsWithMarks(ctx);
   if(!bridge.onSpell(x))return false;
   marks.set(ctx.to,x.cells.find(p=>p.id===ctx.to).bridge);
   return true;
  },
  onTurn(ctx){
   const projected=[...marks].map(([id,bridge])=>({id,bridge}));
   bridge.onTurn({...ctx,cells:projected});
   for(const c of projected)if(!c.bridge)marks.delete(c.id);
  },
  onMove:ctx=>bridge.onMove({...ctx,cells:[{id:ctx.to,bridge:marks.get(ctx.to)}]}),
  projectCell(c,tick){
   const state=marks.get(c.id);
   return state?.expiresAt>tick?{bridge:{...state}}:null;
  },
  movementPassable:ctx=>bridge.movementPassable({...ctx,cell:ctx.cell&&{...ctx.cell,bridge:marks.get(ctx.cell.id)}}),
  snapshot:()=>[...marks].map(([id,v])=>[id,{...v}]),
  restore(s){marks.clear();for(const [id,v] of s??[])marks.set(id,{...v});},
  scoring:({to,preview})=>to?preview.beneficiaries.length:0
 };
}
function describeBridgeEvent(e,coord){
 if(e.type==='bridgeOpen')return e.actor+' otwiera kładkę na '+coord(e.to)+' do czasu '+e.expiresAt+'.';
 if(e.type==='bridgeCross')return e.actor+' wchodzi na kładkę na '+coord(e.to)+'.';
 if(e.type==='bridgeEnd')return 'Kładka na '+coord(e.to)+' znika. Wejście znów zamknięte.';
 return '';
}
module.exports={createCombo,describeBridgeEvent,makeBridge,config};
