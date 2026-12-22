'use strict';
const order=['Północnym skrzydłem','Odcinają łucznika lub maga','Szukają pleców'];
const meaning=['Przejeżdżają przez północną bramkę przy E3.', 'Zbliżają się do tylnej linii, gdzie stoją łucznicy i magowie.', 'Szukają otwartego dojścia do tyłu przeciwnika.'];
function decide({u,phase,legal,units,gate,west,dist,cell,neighbors,clear,weapon,rear,extent}){
 const moves=legal.filter(c=>c.type==='move'), hits=legal.filter(c=>c.type==='attack');
 const foe=units.filter(v=>v.side!==u.side), end=legal.find(c=>c.type==='end');
 const outside=cell(u.at).q>west;
 if(phase===0&&outside){
  const route=(from,to)=>!(cell(from).q>west&&cell(to).q<=west)||to===gate;
  const seen=new Set([u.at]), q=[];
  for(const first of moves)if(route(u.at,first.to)){q.push({at:first.to,first});seen.add(first.to);}
  while(q.length){
   const next=q.shift();if(next.at===gate)return next.first;
   for(const p of neighbors(next.at)){
    if(seen.has(p)||!route(next.at,p)||!clear(p))continue;
    seen.add(p);q.push({at:p,first:next.first});
   }
  }
  return hits.find(h=>foe.some(v=>v.id===h.target&&v.at===gate))??end;
 }
 const rearLine=phase===1?foe.filter(v=>v.weapon==='bow'||v.magic):[];
 const marks=rearLine.length?rearLine:foe;
 const rank=(id)=>{const v=foe.find(x=>x.id===id);return Number(marks.includes(v))*2+Number(phase===2&&rear(u,v));};
 const shot=hits.sort((a,b)=>rank(b.target)-rank(a.target))[0];
 if(shot&&rank(shot.target)>=2)return shot;
 const score=at=>Math.min(...marks.map(v=>{const d=dist(at,v.at),w=weapon(u);return Math.max(0,w.min-d,d-extent({...u,at},v,w))+(phase===2&&d<=w.max&&!rear({...u,at},v)?1:0);}));
 const step=moves.filter(x=>score(x.to)<score(u.at)).sort((a,b)=>score(a.to)-score(b.to)||a.reactions.length-b.reactions.length)[0];
 return step??shot??null;
}
module.exports={order,meaning,decide};
