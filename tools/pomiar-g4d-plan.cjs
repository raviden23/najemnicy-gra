'use strict';
// Accept only a plain public projection. The scorer cannot call the game,
// enemy policy, random source, or inspect a post-command outcome.
const lex=(a,b)=>a<b?-1:a>b?1:0;
const key=c=>[c.type,c.actor,c.target??'',c.group??'',c.to??''].join('/');
const rank=(rows,score)=>[...rows].map(c=>[c,score(c)]).sort((a,b)=>b[1]-a[1]||lex(key(a[0]),key(b[0])))[0];
const priority=f=>!f||!Number.isFinite(f.slack)?0:f.slack<0?0:f.slack===0?32:f.slack===1?17:5;
const directThreat=(f)=>f?.direct??0;
const threat=(f)=>2*directThreat(f)+(f?.reachable??0);
const legalLead=c=>c.type==='lead';
function decide(v,kind){
 const legal=v.options;
 if(!legal.length)throw Error('Brak legalnego wyboru.');
 const fallback=legal.find(c=>c.id===v.fallback);
 if(!fallback)throw Error('Nielegalny fallback.');
 const pending=new Set(v.guides.map(x=>x.actor));
 const preferred=legal.filter(c=>!pending.has(c.actor));
 const choices=preferred.length?preferred:legal;
 // Both reflexes get the full rule and can stage a legal move when there is
 // no command from place. They differ only in protecting an active guide.
 const guide=rank(choices.filter(legalLead),c=>priority(c.family)+(c.family.bank?30:0)-threat(c.risk));
 const cover=rank(choices.filter(c=>c.type==='coverAlly'&&c.cover.live&&c.cover.redirect>0&&!c.cover.downedRisk),c=>c.cover.redirect);
 const stage=rank(choices.filter(c=>c.type==='move'&&c.setup?.gain>0),c=>c.setup.gain*7-threat(c.setup.risk));
 if(kind==='prowadzenie'||kind==='prowadzenie-oslona'){
  if(kind==='prowadzenie-oslona'&&cover)return cover[0].id;
  return (guide??stage)?.[0].id??(choices.includes(fallback)?fallback.id:choices[0].id);
 }
 if(kind==='prowadzenie-pozno'){
  if(guide&&v.enemyReady){
   const leads=choices.filter(legalLead);
   const other=choices.filter(c=>c.type!=='lead'&&leads.some(l=>l.actor!==c.actor));
   const wait=other.find(c=>c.id===v.fallback)??other.find(c=>c.type==='attack')??other.find(c=>c.type==='guard')??other.find(c=>c.type==='move');
   if(wait)return wait.id;
  }
  return (guide??stage)?.[0].id??(choices.includes(fallback)?fallback.id:choices[0].id);
 }
 if(kind!=='wazenie')throw Error('Nieznany plan.');
 const score=c=>{
  const risk=threat(c.risk), abandon=pending.has(c.actor)?52:0;
  let merit;
  if(c.type==='rescue')merit=99+(c.rescue?.terminal?8:0);
  else if(legalLead(c)){
   const f=c.family;
   const unresolved=c.delay==='next-round';
   const slow=f.slack<0?22:0;
   // An early exposed lead is not the same as a protected or final
   // activation. Reserve those activations unless the clock forces a risk.
   merit=61+priority(f)+Number(f.bank)*18+Math.min(2,f.forward)*8
     -(unresolved?31:0)-slow-risk*8+(c.risk.downed? -34:0)
     +Math.min(2,c.risk.availableCover)*7;
  } else if(c.type==='coverAlly'){
   const f=c.cover;
   merit=f.live&&f.redirect>0?61+Math.min(2,f.redirect)*12+priority(f.family)/2
     +Number(f.protectedDown)*13-Number(f.downedRisk)*40:8;
  } else if(c.type==='attack'){
   const q=c.attack;
   merit=28+1.6*q.damage+1.05*q.kill+0.22*q.clear+0.21*q.removeThreat
     +Number(q.last)*q.kill/4;
  } else if(c.type==='move'||c.type==='return'){
   const f=c.setup;
   merit=11+10*(f?.gain??0)+14*Number(f?.attackGain)+3*(f?.approach??0)
     -threat(f?.risk)*5-Number(f?.risk?.downed)*23;
  } else if(c.type==='disengage'){
   merit=c.setup?.wasExposed&&c.setup.risk.direct===0?44:0;
  } else if(c.type==='guard'){
   merit=c.risk.downed?35:13;
  } else merit=0;
  return merit-abandon;
 };
 return rank(legal,score)[0].id;
}
module.exports={decide};
