'use strict';
// Dane wyłącznie z publicznego preview legalnego własnego rozkazu.
function vantageLines(f,p,coord,odds){
 if(!p)return [];
 const rows=[];
 if(p.rear===true)rows.push('Cios od tyłu');
 if(p.walls?.length)rows.push('Niski murek obniża szansę strzału');
 if(odds&&p.elevation?.relation==='higher')rows.push('Z góry: łatwiej trafić');
 if(odds&&p.elevation?.relation==='lower')rows.push('Pod górę: trudniej trafić');
 const bonus=p.elevation?.rangeBonus;
 if(Number.isInteger(bonus)&&bonus>0)rows.push('Większy zasięg z góry: +'+bonus+(bonus===1?' pole':' pola'));
 const alternatives=(p.intercepts??[]).flatMap(x=>{
  if(!Number.isFinite(x.chancePct)||x.chancePct<=0||x.chancePct>100)return [];
  const name=x.kind==='unit'?f.units?.find(u=>u.id===x.id)?.id:x.kind==='terrain'&&typeof x.at==='string'?'przeszkoda '+coord(x.at):null;
  return name?[name+' '+String(x.chancePct).replace('.',',')+'%']:[];
 });
 if(alternatives.length)rows.push('Wśród pudeł w cel, może też trafić: '+alternatives.join(', ')+' (szanse na każdy strzał)');
 return rows;
}
module.exports={vantageLines};
const facingText=f=>['→','↗','↖','←','↙','↘'][f]??'';
function terrainText(p){return [p?.lowWall?'niski murek':'',p?.elevation?'wysokość '+p.elevation:''].filter(Boolean).join(' · ');}
module.exports.facingText=facingText;
module.exports.terrainText=terrainText;
