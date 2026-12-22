'use strict';
const f=require('./field.cjs');
const convoy=require('./convoy.cjs');
const hands=require('./busy-hands.cjs');
const condition=require('./condition.cjs');
const unit=(b,id)=>b.units.find(u=>u.id===id);
// The crew values a parcel more than a kill. Value a usable trace as a
// route, not as a special reward. Distant raiders converge on the loose goods
// while bodyguards try to intercept someone who already carries the other bag.
function raiderScore(b,c,u,v){
  const gate=f.mission(b).gates[u.side];
  const cargo=f.carried(b,u);
  const rivals=f.opposed(b,u);
  const carriers=rivals.filter(x=>f.carried(b,x));
  const loose=b.parcels.filter(p=>p.at);
  if(c.type==='deliver')return 5000;
  if(c.type==='pickup'||c.type==='relay')return 3500;
  if(c.type==='handoff')return f.dist(v.at,gate)<f.dist(u.at,gate)&&v.ready?1050:0;
  if(c.type==='rescue')return 550;
  if(c.type==='attack')return (f.carried(b,v)?1540:705)-v.hp-v.equipment.durability;
  if(c.type==='guard')return 100;
  const places=cargo?[gate]:loose.length?loose.map(x=>x.at):(carriers.length?carriers:rivals).map(x=>x.at);
  const d=where=>Math.min(...places.map(place=>f.dist(where,place)));
  const cost=d(c.to),gain=d(u.at)-cost;
  const leave=c.type==='disengage';
  const bonus=c.type==='return'?12:0;
  if(cargo)return (cost===0?3200:gain>0?2200:gain===0?610:25)-20*cost+bonus;
  if(loose.length&&cost===0)return (leave?990:2550)+bonus;
  const intercept=carriers.some(x=>f.reach(u,c.to,x.at));
  if(!leave&&intercept)return 1400+bonus;
  if(!leave&&rivals.some(x=>f.reach(u,c.to,x.at)))return 660+bonus;
  if(leave&&gain<=0)return -5;
  return (loose.length?820:370)+gain*30-cost*12+bonus-(leave?150:0);
}
// At the ford they protect a single crossing. At the toll the two goals
// are independent: a cheap second denial may beat a useless third attack.
function interceptFamily(b,c,u,v,aim){
  const plan=convoy.raidAim(b,u),family=plan.family,at=aim?.at??plan.at;
  const d=x=>f.dist(x,at);
  const hold=u.at===at;
  const rivals=f.opposed(b,u);
  if(c.type==='attack')return 99+(f.dist(v.at,family.at)<=1?33:0)-v.hp;
  if(c.type==='guard')return hold?108:(condition.tired(u)||condition.shaken(u)?47:0);
  if(c.type==='rescue')return 101;
  if(!c.to||hold)return -10;
  const gain=d(u.at)-d(c.to);
  const fight=rivals.some(x=>f.dist(x.at,family.at)<=1&&f.reach(u,c.to,x.at));
  return 47+gain*19-d(c.to)*11+(c.to===at?107:0)+(fight?18:0)-(c.type==='disengage'?33:0);
}
function fordPressure(b,c,u,aim){
 if(c.type==='rescue')return 120;
 if(c.type==='guard')return 30;
 if(!c.to||!aim.at)return -1;
 const leave=c.type==='disengage'||f.tied(b,u)&&c.type!=='return';
 const reachable=!leave&&f.reach(u,c.to,aim.at);
 return 65+20*(f.dist(u.at,aim.at)-f.dist(c.to,aim.at))+(reachable?125:0)-(leave?45:0);
}
function control(b,c,u,v,local){
  if(local){
    const aim=local.intents.get(u.id);
    const target=local.byId.get(v?.id);
    if(c.type==='attack'&&(u.fordRole==='pressure'||target?.important))return 350+target.priority;
    if(u.fordRole==='pressure')return fordPressure(b,c,u,aim);
    return interceptFamily(b,c,u,v,aim);
  }
  if(b.convoy)return interceptFamily(b,c,u,v);
  const goals=f.objectives(b),rivals=f.opposed(b,u),allies=f.standing(b,u.side);
  const hold=goals.includes(u.at),toll=goals.length>1;
  if(c.type==='attack')return 145+(goals.includes(v.at)?toll?62:20:0)-v.hp-v.equipment.durability;
  if(c.type==='rescue')return 109;
  if(c.type==='guard')return hold?99:(condition.tired(u)||condition.shaken(u)?52:0);
  const free=goals.filter(g=>!allies.some(x=>x.at===g));
  const focus=free.length?free:goals;
  const distance=Math.min(...focus.map(g=>f.dist(g,c.to)));
  const canHarass=rivals.some(t=>f.reach(u,c.to,t.at));
  const atGoal=goals.includes(c.to);
  return 40-distance*6+(atGoal?(toll?132:65):0)+(canHarass?26:0)-(c.type==='disengage'?(atGoal&&toll?20:70):0)-(hold?90:0);
}
// Distance to an open side of the prey, not through the backs of the pack.
// Recompute when a unit moves; cache only within this visible decision.
function approach(b){
  const closed=new Set([...f.terrain(b).blocked,...f.standing(b).map(u=>u.at)]);
  const fields=new Map();
  return (victim,to)=>{
    if(!fields.has(victim.at)){
      const d={[victim.at]:0},q=[victim.at];
      for(let i=0;i<q.length;i++){
        const cell=q[i];
        for(const step of f.edges[cell])if(!closed.has(step)&&d[step]===undefined){
          d[step]=d[cell]+1;q.push(step);
        }
      }
      fields.set(victim.at,d);
    }
    return fields.get(victim.at)[to]??Infinity;
  };
}
function hunter(b,c,u,v,distance){
  const rivals=f.opposed(b,u);
  const escorts=x=>rivals.filter(y=>y!==x&&f.adjacent(x.at,y.at)).length;
  const exposed=x=>(10-x.hp)*8-x.equipment.durability*2-escorts(x)*21+(x.injury?14:0);
  const flank=to=>f.standing(b,u.side).some(x=>x!==u&&f.adjacent(x.at,to));
  if(c.type==='attack')return 182+exposed(v);
  if(c.type==='guard')return condition.tired(u)?58:0;
  if(c.type==='rescue')return 15;
  // Prefer a flank if it completes an encirclement. No parcel, price,
  // checkpoint or future roll is consulted by a beast.
  if(!c.to)return -1;
  const reach=victim=>f.reach(u,c.to,victim.at);
  const value=x=>exposed(x)-13*distance(x,c.to)+(reach(x)?110:0);
  return 72+Math.max(...rivals.map(value))+(c.type==='return'?12:0)-(c.type==='disengage'?65:0)-(flank(c.to)?5:0);
}
// A65 pilot: compare rounded-off choices only after the usual side-wide scoring.
function clearObstruction(b,best,moves,legal){
  if(b.missionId!=='recover'||b.enemyId!=='raiders'||best.type!=='move')return best;
  const u=unit(b,best.actor);
  if(f.carried(b,u))return best;
  const loose=b.parcels.filter(x=>x.at);
  if(!loose.length)return best;
  const distance=at=>Math.min(...loose.map(x=>f.dist(at,x.at)));
  if(distance(best.to)<distance(u.at))return best;
  const tied=loose.filter(x=>f.dist(best.to,x.at)===distance(best.to));
  if(tied.length!==1)return best;
  const [parcel]=tied,blocker=f.opposed(b,u).find(v=>v.at===parcel.at);
  if(!blocker||f.dist(u.at,parcel.at)!==distance(u.at))return best;
  const routes=f.routes(b,u),gate=f.mission(b).gates[u.side];
  if(routes[best.to]?.vein)return best;
  const after=cmd=>legal({...b,active:u.id,units:b.units.map(x=>x===u?{...u,at:cmd.to}:x)});
  if(after(best).some(c=>c.type!=='guard'))return best;
  return moves.find(c=>c.actor===u.id&&c.type==='move'&&!routes[c.to]?.vein
    &&f.dist(c.to,parcel.at)<f.dist(best.to,parcel.at)
    &&f.dist(c.to,parcel.at)<f.dist(u.at,parcel.at)
    &&f.dist(c.to,gate)<=f.dist(best.to,gate)
    &&after(c).some(x=>x.type==='attack'&&x.target===blocker.id))||best;
}
function choose(b,legal){
  const moves=legal(b);
  if(!moves.length)throw Object.assign(Error('BATTLE_FINISHED'),{code:'BATTLE_FINISHED'});
  const distance=b.side==='enemy'&&b.enemyId==='swarm'?approach(b):null;
  const focus=b.side==='enemy'&&convoy.moving(b)?convoy.pressureState(b):null;
  const local=focus?{byId:new Map(focus.map(x=>[x.u.id,x])),
    intents:new Map(f.standing(b,'enemy').map(u=>[u.id,convoy.intent(b,u,focus)]))}:null;
  const score=c=>{
    if(c.type==='retreat')return -999;
    const u=unit(b,c.actor),v=unit(b,c.target);
    if(f.beast(u))return hunter(b,c,u,v,distance);
    if(b.parcels.length)return raiderScore(b,c,u,v);
    return control(b,c,u,v,local);
  };
  // Deterministic first maximum; the order of visible legal choices breaks ties.
  let best=moves[0],high=-Infinity;
  for(const cmd of moves){const points=score(cmd);if(points>high){best=cmd;high=points;}}
  return hands.retarget(b,clearObstruction(b,best,moves,legal),moves);
}
module.exports={choose};
