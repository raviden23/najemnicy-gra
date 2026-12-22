'use strict';
// A single direct, public-state player. No RNG, private state or calls to choose.
function policy(e,b,kind='weigh'){
  const {A,C,field:f}=e, legal=A.legal(b).filter(c=>c.type!=='retreat'), foes=f.standing(b,'enemy'), ready=foes.filter(x=>x.ready);
  const plans=C.preview(b), pending=b.hands.guides, left=9-b.round;
  const bank=at=>Math.min(...C.bank.map(p=>f.dist(at,p)));
  const paths=plans.flatMap(g=>g.choices.filter(x=>x.reason==='escort').map(x=>({g,to:x.at}))).filter(x=>!pending.some(p=>p.no===x.g.no));
  const leadable=(u,at)=>paths.filter(x=>f.dist(at,x.to)<=1&&u.hp>0);
  const aboutToFall=(u,at)=>u.hp<=5&&u.equipment.durability<=2&&ready.some(v=>f.reach(v,v.at,at));
  const reflex=legal.find(c=>c.type==='lead');if(kind==='lead-first'&&reflex)return reflex;
  if(kind==='late-first'&&reflex&&!ready.length)return reflex;
  const raw=c=>{
    const u=A.unit(b,c.actor);
    if(c.type==='rescue')return 125-(9-left);
    if(c.type==='coverAlly'){
      const v=A.unit(b,c.target),guide=pending.find(g=>g.actor===v.id);
      const anticipates=v.ready&&ready.length>1&&leadable(v,v.at).length;
      if((!guide&&!anticipates)||!aboutToFall(v,v.at)||aboutToFall(u,u.at)||!ready.some(w=>f.reach(w,w.at,v.at)&&f.reach(w,w.at,u.at)))return -15;
      return guide?86:73;
    }
    if(c.type==='attack'){
      const p=A.preview(b,c),victim=A.unit(b,c.target),value=x=>(x.hp??0)+(x.armor??0)*0.45;
      const kill=(p.effects.full.down?p.odds.full:0)+(p.effects.graze.down?p.odds.graze:0);
      return 30+(p.odds.full*value(p.effects.full)+p.odds.graze*value(p.effects.graze))/12+kill*0.68+
        (foes.length===1&&b.round>=4?Math.min(16,kill/5):0)+(victim?.ready?5:0);
    }
    if(c.type==='lead'){
      if((kind==='late-first'&&ready.length)||(left===1&&!ready.length))return -60;
      const g=plans.find(x=>x.no===c.group), due=left-bank(g.at), advances=bank(g.at)-bank(c.to);
      return 56+advances*10+(bank(c.to)===0?32:0)+(due===0?24:due===1?10:0)-
        (!ready.length?30:0)-(aboutToFall(u,u.at)?28:0)+Math.max(0,4-bank(g.at));
    }
    if(c.type==='move'||c.type==='return'){
      const hit=foes.some(v=>f.reach(u,c.to,v.at)), here=foes.some(v=>f.reach(u,u.at,v.at));
      const go=leadable(u,c.to),now=leadable(u,u.at);
      const n=(hit&&!here?43:hit?18:0)+(go.length&&!now.length?32:0)+(go.some(x=>bank(x.to)===0)&&!now.some(x=>bank(x.to)===0)?17:0)-
        (aboutToFall(u,c.to)?15:0);
      const before=Math.min(9,...foes.map(v=>f.dist(u.at,v.at))),after=Math.min(9,...foes.map(v=>f.dist(c.to,v.at)));
      return n+Math.max(-8,(before-after)*6);
    }
    if(c.type==='disengage')return aboutToFall(u,u.at)&&!aboutToFall(u,c.to)?38:-12;
    if(c.type==='guard')return aboutToFall(u,u.at)?36:7;
    return -40;
  };
  const score=c=>raw(c)-(kind==='weigh'&&pending.some(g=>g.actor===c.actor)&&legal.some(o=>o.actor!==c.actor)?38:0);
  return legal.map((c,i)=>[c,score(c),i]).sort((a,z)=>z[1]-a[1]||a[2]-z[2])[0]?.[0];
}
module.exports={policy};
