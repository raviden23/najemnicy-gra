'use strict';
const h=c=>[c.charCodeAt(0)-65,Number(c.slice(1))-1];
function d(a,b){const [x,y]=h(a),[u,v]=h(b),q=x-(y>>1)-u+(v>>1),r=y-v;return (Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2;}
const cmp=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]<b[i])return -1;if(a[i]>b[i])return 1;}return 0;};
const best=(a,key)=>[...a].sort((x,y)=>cmp(key(x),key(y)))[0]??null;
function focus(s){
 const g=best(s.groups,g=>[Number(!s.intents.some(x=>x.targetGroup===g.no)),Number(!g.step||!s.intents.some(x=>x.at===g.step)),g.no]);
 if(!g)return {g:null,q:null};
 const dd=a=>Math.min(...s.gates.map(x=>d(a,x)));
 return {g,q:g.step||best(s.cells.filter(x=>d(x,g.at)===1&&dd(x)<dd(g.at)),x=>[dd(x),...h(x)])||g.at};
}
function assign(s,arm,incumbent){
 const {q}=focus(s);
 if(!q||['B','P','H'].includes(arm))return null;
 const [k]=arm.split('-');
 if(k==='M')return best(s.ready,id=>[d(s.people.find(u=>u.id===id).at,q),Number(incumbent!==id),s.order.indexOf(id)]);
 return {L:s.order[0],S:s.order[1],K:s.order[2]}[k];
}
function possibilities(s,actor=s.actor.id,mode='E'){
 const me=s.people.find(p=>p.id===actor);
 const here={to:me.at,cost:0,order:null};
 const spots=[here,...(['B','H'].includes(mode)?[]:s.available[actor].moves)];
 const out=[];
 for(const spot of spots){
   if(mode!=='B')for(const v of s.foes){
     const reach=d(spot.to,v.at);
     const can=spot.order?spot.attackAllowed&&reach>=me.min&&reach<=me.max:s.available[actor].direct.includes(v.id);
     if(can)out.push({spot,v,action:{type:'attack',actor,target:v.id}});
   }
   out.push({spot,v:null,action:spot.order?.type==='disengage'?null:{type:'guard',actor}});
 }
 return out;
}
function decide(s,arm,escort){
 const {q,g}=focus(s),me=s.actor;
 const mode=['B','H'].includes(arm)?arm:escort===me.id&&g?'E':'P';
 const V=possibilities(s,me.id,mode);
 const near=at=>s.foes.length?Math.min(...s.foes.map(v=>d(at,v.at))):99;
 const tail=({spot,v})=>[spot.cost,Number(!!spot.order),Number(spot.order?.type==='return'),...h(spot.to),...(v?h(v.at):[99,99]),v?.id??'',s.order.indexOf(me.id)];
 const wrongGuard=({spot,action})=>Number(g.status==='escort'&&!(action?.type==='guard'&&d(spot.to,q)<=1));
 function threat(v){
   if(!v)return 3;
   const o=s.intents.find(x=>x.foe===v.id);
   if(o?.kind!=='pressure')return 2;
   if(o.targetGroup===g?.no||o.at===q)return 0;
   return o.wounded||o.escorts?.length?1:2;
 }
 const keys=mode==='E'?(o)=>{
   const a=wrongGuard(o),delta=d(o.spot.to,q),b=threat(o.v);
   return [a,...(arm.endsWith('-T')?[b,delta]:[delta,b]),o.v?d(me.at,o.v.at):99,...tail(o)];
 }:o=>[Number(!o.v),o.v?d(me.at,o.v.at):near(o.spot.to),...tail(o)];
 const pick=best(V,keys);
 return {actor:me.id,mode,q,group:g?.no??null,from:me.at,to:pick.spot.to,move:pick.spot.order,action:pick.action,
  samePositionAttack:V.some(x=>x.action?.type==='attack'&&x.spot.to===pick.spot.to),
  otherPositionAttack:V.some(x=>x.action?.type==='attack'&&x.spot.to!==pick.spot.to)};
}
module.exports={d,focus,assign,decide,possibilities};
