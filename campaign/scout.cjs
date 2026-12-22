'use strict';
// A scout reports a deployment, not a guaranteed reply. The list is also
// available in the text client; the drawing is a view, never another board.
const f=require('../battle/field.cjs');
const convoy=require('../battle/convoy.cjs');
const gear=require('../battle/data/gear.json');
const factions=require('../battle/data/opposition.json');
const p=require('./pl.json').scout;
const eye=require('../shared/skills.json').keen;
const here=at=>{const [c,r]=f.coords[at];return [20+c*33+(r%2?16.5:0),19+r*28.5]};
function sheet(job,party,escape){
 const b={missionId:job.missionId,terrainId:job.terrainId,offerId:job.id,convoy:job.missionId==='ford'};
 const m=f.mission(b), ground=f.terrain(b);
 const posts=job.missionId==='ford'?convoy.bank:m.targets||[];
 const parcels=m.parcels||[];
 const allies=party.map(u=>({name:u.name,at:(m.starts||f.data.starts)[u.startSlot]}));
 const goals=m.gates?{[m.gates.player]:'exit',[m.gates.enemy]:'enemyExit'}:{};
 const places=s=>s.map(u=>u.at+' '+u.name).join(' · ');
 const enemies=job.intelligence.formation, pack=factions[job.enemyId];
 const enemyText=enemies.map(u=>u.at+' '+u.name+' ('+
   (pack.natural?.name||gear.weapons[u.weaponId].name)+', '+(pack.hide?.name||gear.armors[u.armorId].name)+')').join(' · ');
 const rows=[[p.ally,places(allies)],[p.enemy,enemyText]];
 if(parcels.length)rows.push([p.loading,places(parcels)],[p.out,p.ally+' '+m.gates.player+' · '+p.enemy+' '+m.gates.enemy]);
 else rows.push([b.convoy?p.bank:p.aim,posts.join(' · ')]);
 const targets=new Set([...parcels.map(o=>o.at),...posts,...Object.keys(goals)]);
 const fg=[],bg=[];
 for(const at of f.cells){
   const [x,y]=here(at),water=ground.blocked.includes(at);
   const role=enemies.some(u=>u.at===at)?'foe':allies.some(u=>u.at===at)?'us':targets.has(at)?'goal':water?'water':ground.vein.includes(at)?'vein':'plain';
   bg.push('<path class="cp-land cp-land-'+role+'" d="M'+x+' '+(y-17)+'l15 8v18l-15 8 -15 -8v-18Z"/>');
   if(targets.has(at))fg.push('<circle cx="'+x+'" cy="'+y+'" r="13" class="cp-goal-'+(goals[at]||'item')+'"/>');
   if(role==='foe'||role==='us'||targets.has(at))fg.push('<text x="'+x+'" y="'+(y+4)+'">'+at+'</text>');
 }
 const tp=job.intelligence.wheel;
 if(tp&&job.intelligence.house){
   const [x,y]=here(tp.end),[u,v]=here(tp.start);
   bg.push('<path class="cp-wheel-track" d="M'+x+' '+y+' Q'+((x+u)/2)+' '+(v-42)+' '+u+' '+v+'"/>');
 }
 const plan='<svg class="cp-scout-map" aria-hidden="true" viewBox="0 0 322 209">'+bg.join('')+fg.join('')+'</svg>';
 return rows.map(([category,detail])=>'<p><b>'+escape(category)+':</b> '+escape(detail)+'</p>').join('')+plan;
}
function brief(job,c,party,h){
 const q=job.intelligence;
 if(!q)return '';
 const by=q.observer==='home'?p.deck:q.observer?c.roster[q.observer].name+(c.home.crew.includes(q.observer)?' '+p.inCamp:'')+' · '+eye.name:'';
 let note='';
 if(q.wheel&&!q.house){
   const way=q.travelCost;
   if(q.eta)note=p.coming.replace('{h}',q.eta)+(job.earnsEarly&&q.eta>job.earlyUntil?' '+p.late.replace('{money}',job.earlyBonus):'');
   else if(way){
     const when=c.hour+way.hours;
     const quote=p.launch.replace('{hours}',way.hours).replace('{fuel}',way.fuel).replace('{have}',way.onHand);
     const missed=job.earnsEarly&&when>job.earlyUntil;
     note=p.need+' '+quote+(missed?' '+p.reach.replace('{money}',job.earlyBonus):'');
   }else note=p.later+' '+p.need;
   if(c.undertaking?.offerId===job.id){
     const eta=q.eta||(way&&c.hour+way.hours);
     const partyEta=c.travel?c.hour+c.travel.duration-c.travel.elapsed:c.hour;
     const funded=way&&way.fuel<=way.onHand;
     const head=q.eta?p.arrives.replace('{h}',q.eta):
       funded?p.callIn.replace('{fuel}',way.fuel).replace('{h}',eta):
       way?p.short.replace('{n}',way.fuel-way.onHand):p.later;
     const late=(q.eta||funded)&&job.earlyBonus&&c.hour<=job.earlyUntil&&Math.max(partyEta,eta)>job.earlyUntil;
     const track=p.optional.replace('{end}',q.wheel.end).replace('{start}',q.wheel.start).replace('{max}',q.wheel.capacity).replace('{round}',q.wheel.expires);
     note=head+' '+track+(late?' '+p.late.replace('{money}',job.earlyBonus):'');
   }
 }
 return (note?'<p class="cp-hint cp-house-away">'+h(note)+'</p>':'')+
   (by?'<details class="cp-scout" data-scout><summary>'+h(p.watched+' · '+by)+'</summary>'+
     sheet(job,party,h)+'<small>'+h(p.posting)+'</small></details>':'');
}
function warning(q){
 const w=q.wheel;
 return p.entry.replace('{end}',w.end).replace('{start}',w.start).replace('{max}',w.capacity).replace('{round}',w.expires)+' '+p.clear;
}
module.exports={brief,warning};
